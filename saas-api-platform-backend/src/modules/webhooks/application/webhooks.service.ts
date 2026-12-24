import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { Prisma, WebhookEndpoint, WebhookOutbox } from '@prisma/client';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import {
  assertSafeUrl,
  parseHostList,
  UnsafeDestinationError,
} from '../../../shared/net/safe-http';
import { NotifierService } from '../../../shared/realtime/notifier.service';
import { generateSecretKey } from '../../../shared/utils/crypto.util';
import { SecretBox } from '../../../shared/utils/secret-box';
import { retryDelay, subscribesTo, WebhookEvent } from '../domain/webhook-events';
import { DELIVERY_FIELDS, WebhookDispatcher } from '../infrastructure/webhook-dispatcher';
import { CreateWebhookDto, UpdateWebhookDto } from '../presentation/http/dto/webhook.dto';
import { t } from '../../../shared/i18n/translate';

export type WebhookEndpointView = Pick<
  WebhookEndpoint,
  'id' | 'organizationId' | 'targetUrl' | 'events' | 'status' | 'createdBy' | 'createdAt'
> & { secretPreview: string };

/** An endpoint that is paused keeps its events and looks again this much later. */
const PAUSED_WAIT_MS = 5 * 60_000;

@Injectable()
export class WebhooksService {
  private readonly policy;
  private readonly secrets: SecretBox;
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatcher: WebhookDispatcher,
    private readonly audit: AuditService,
    private readonly notifier: NotifierService,
    config: ConfigService,
  ) {
    this.secrets = new SecretBox(config.get<string>('DATA_ENCRYPTION_KEY'));
    this.policy = {
      allowPrivateHosts: parseHostList(config.get<string>('OUTBOUND_ALLOW_PRIVATE_HOSTS')),
      allowHttp: config.get<string>('NODE_ENV') !== 'production',
    };
  }

  /**
   * The signing secret has to stay readable (it signs every delivery), so the API
   * treats it like an API key: shown once, on creation or rotation, and only a short
   * prefix afterwards.
   */
  private view(endpoint: WebhookEndpoint): WebhookEndpointView {
    const { id, organizationId, targetUrl, events, status, createdBy, createdAt } = endpoint;
    const secret = this.secrets.open(endpoint.secretKey);
    const secretPreview = `${secret.length <= 10 ? '' : secret.slice(0, 10)}••••`;
    return { id, organizationId, targetUrl, events, status, secretPreview, createdBy, createdAt };
  }

  /** Each endpoint with the number of its events that could not be delivered. */
  async list(user: AuthUser): Promise<(WebhookEndpointView & { failedEvents: number })[]> {
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: { organizationId: user.orgId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
    const failed = await this.prisma.webhookOutbox.groupBy({
      by: ['endpointId'],
      where: { endpointId: { in: endpoints.map(({ id }) => id) }, failedAt: { not: null } },
      _count: true,
    });
    return endpoints.map((endpoint) => ({
      ...this.view(endpoint),
      failedEvents: failed.find(({ endpointId }) => endpointId === endpoint.id)?._count ?? 0,
    }));
  }

  private async assertReachable(targetUrl: string): Promise<void> {
    try {
      await assertSafeUrl(targetUrl, this.policy);
    } catch (error) {
      if (error instanceof UnsafeDestinationError) throw new BadRequestException(error.message);
      throw error;
    }
  }

  async create(user: AuthUser, dto: CreateWebhookDto) {
    await this.assertReachable(dto.targetUrl);
    const secret = generateSecretKey('whsec_');
    const endpoint = await this.prisma.webhookEndpoint.create({
      data: {
        organizationId: user.orgId,
        userId: user.userId,
        targetUrl: dto.targetUrl,
        secretKey: this.secrets.seal(secret),
        events: dto.events,
        createdBy: user.email,
      },
    });
    await this.audit.record(user, {
      action: 'WEBHOOK_CREATED',
      resourceType: 'WEBHOOK',
      resourceId: endpoint.id,
      description: endpoint.targetUrl,
    });
    return { ...this.view(endpoint), secret };
  }

  /**
   * Changes the address or events, or pauses the endpoint. The secret stays, so the
   * receiver keeps working. A paused endpoint gets no new events; those already waiting
   * are sent once it is active again.
   */
  async update(user: AuthUser, id: string, dto: UpdateWebhookDto) {
    const before = await this.findOwned(user, id);
    if (dto.targetUrl) await this.assertReachable(dto.targetUrl);
    const endpoint = await this.prisma.webhookEndpoint.update({
      where: { id },
      data: {
        targetUrl: dto.targetUrl,
        events: dto.events,
        status: dto.isActive === undefined ? undefined : dto.isActive ? 'ACTIVE' : 'PAUSED',
        updatedBy: user.email,
      },
    });
    if (before.status !== 'ACTIVE' && endpoint.status === 'ACTIVE') {
      await this.prisma.webhookOutbox.updateMany({
        where: { endpointId: id, sentAt: null, failedAt: null },
        data: { nextAttempt: new Date() },
      });
    }
    const describe = ({ targetUrl, events, status }: WebhookEndpoint) =>
      `${targetUrl} ${events} ${status}`;
    await this.audit.record(user, {
      action: 'WEBHOOK_UPDATED',
      resourceType: 'WEBHOOK',
      resourceId: id,
      description: `${describe(before)} -> ${describe(endpoint)}`,
    });
    return this.view(endpoint);
  }

  /**
   * Replaces the signing secret at once. Deliveries already queued are signed
   * with the new secret when they are sent, so update the receiver first.
   */
  async rotateSecret(user: AuthUser, id: string) {
    await this.findOwned(user, id);
    const secret = generateSecretKey('whsec_');
    const endpoint = await this.prisma.webhookEndpoint.update({
      where: { id },
      data: { secretKey: this.secrets.seal(secret), updatedBy: user.email },
    });
    await this.audit.record(user, {
      action: 'WEBHOOK_SECRET_ROTATED',
      resourceType: 'WEBHOOK',
      resourceId: id,
      description: endpoint.targetUrl,
    });
    return { ...this.view(endpoint), secret };
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    const endpoint = await this.findOwned(user, id);
    await this.prisma.$transaction([
      this.prisma.webhookEndpoint.update({ where: { id }, data: { isDeleted: true } }),
      // Nobody can receive, see or replay them any more.
      this.prisma.webhookOutbox.deleteMany({ where: { endpointId: id, sentAt: null } }),
    ]);
    await this.audit.record(user, {
      action: 'WEBHOOK_DELETED',
      resourceType: 'WEBHOOK',
      resourceId: id,
      description: endpoint.targetUrl,
    });
  }

  /**
   * Stores `eventType` in the outbox for every active endpoint of the organization
   * subscribed to it (or to `*`). Pass the transaction of the business change, so the
   * event exists if and only if the change was committed. `flushOutbox` signs, sends
   * and retries it, so a slow or failing receiver never blocks the operation.
   */
  async publish(
    organizationId: string,
    eventType: WebhookEvent,
    payload: Record<string, unknown>,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const endpoints = await db.webhookEndpoint.findMany({
      where: { organizationId, status: 'ACTIVE', isDeleted: false },
      select: { id: true, events: true },
    });
    const subscribed = endpoints.filter((endpoint) => subscribesTo(endpoint.events, eventType));
    if (subscribed.length)
      await db.webhookOutbox.createMany({
        data: subscribed.map((endpoint) => ({
          endpointId: endpoint.id,
          eventType,
          payload: payload as Prisma.InputJsonObject,
        })),
      });
    return subscribed.length;
  }

  // A lease survives worker crashes. Replayed attempts retain the event ID.
  @Interval(1000)
  async flushOutbox() {
    const now = new Date();
    const due = await this.prisma.webhookOutbox.findMany({
      where: { sentAt: null, failedAt: null, nextAttempt: { lte: now } },
      orderBy: { nextAttempt: 'asc' },
      take: 10,
    });
    await Promise.all(
      due.map(async (event) => {
        const lease = await this.prisma.webhookOutbox.updateMany({
          where: {
            id: event.id,
            sentAt: null,
            failedAt: null,
            nextAttempt: { lte: now },
            attempts: event.attempts,
          },
          data: { nextAttempt: new Date(Date.now() + 60000) },
        });
        if (lease.count) await this.attempt(event);
      }),
    );
  }

  private async attempt(event: WebhookOutbox): Promise<void> {
    const endpoint = await this.prisma.webhookEndpoint.findFirst({
      where: { id: event.endpointId, isDeleted: false },
    });
    if (!endpoint) {
      await this.prisma.webhookOutbox.deleteMany({ where: { id: event.id } });
      return;
    }
    const save = (data: Prisma.WebhookOutboxUpdateManyMutationInput) =>
      this.prisma.webhookOutbox.updateMany({
        where: { id: event.id, attempts: event.attempts, sentAt: null },
        data,
      });
    if (endpoint.status !== 'ACTIVE') {
      await save({ nextAttempt: new Date(Date.now() + PAUSED_WAIT_MS) });
      return;
    }

    let sent = false;
    try {
      const result = await this.dispatcher.deliver(
        {
          eventId: event.id,
          occurredAt: event.createdAt,
          endpointId: event.endpointId,
          eventType: event.eventType,
          payload: event.payload as Record<string, unknown>,
        },
        event.attempts,
      );
      sent = result.success;
    } catch (error) {
      this.logger.warn(`Webhook delivery ${event.id} failed: ${(error as Error).message}`);
    }
    const attempts = event.attempts + 1;
    if (sent) {
      await save({ attempts, sentAt: new Date() });
      return;
    }
    const delay = retryDelay(attempts);
    if (delay !== null) {
      await save({ attempts, nextAttempt: new Date(Date.now() + delay) });
      return;
    }
    // Only the first of a series is announced: the page lists the others.
    const others = await this.prisma.webhookOutbox.count({
      where: { endpointId: endpoint.id, failedAt: { not: null } },
    });
    await save({ attempts, failedAt: new Date() });
    this.logger.error(`Webhook needs review: ${event.id}`);
    if (others === 0) {
      const params = { event: event.eventType, url: endpoint.targetUrl };
      const { organizationId, userId } = endpoint;
      const contact = await this.notifier.memberOrOwner(organizationId, userId);
      await this.notifier.store([contact], 'webhook_failed', params, 'WARNING');
      this.notifier.announce([contact], { event: 'webhook:failed' });
    }
  }

  /** Events that were given up, newest first. */
  async failed(user: AuthUser, endpointId: string) {
    await this.findOwned(user, endpointId);
    return this.prisma.webhookOutbox.findMany({
      where: { endpointId, failedAt: { not: null } },
      select: { id: true, eventType: true, attempts: true, createdAt: true, failedAt: true },
      take: 100,
      orderBy: { failedAt: 'desc' },
    });
  }

  /** Sends one event that was given up again, or all of them. Returns how many. */
  async replay(user: AuthUser, endpointId: string, eventId?: string): Promise<number> {
    const endpoint = await this.findOwned(user, endpointId);
    if (endpoint.status !== 'ACTIVE') throw new BadRequestException(t('webhook.paused'));
    return this.prisma.$transaction(async (db) => {
      const { count } = await db.webhookOutbox.updateMany({
        where: { id: eventId, endpointId, failedAt: { not: null } },
        data: { attempts: 0, failedAt: null, nextAttempt: new Date() },
      });
      if (count === 0) throw new NotFoundException(t('webhook.nothing_to_replay'));
      await this.audit.record(
        user,
        {
          action: 'WEBHOOK_REPLAY',
          resourceType: 'WEBHOOK',
          resourceId: endpointId,
          description: eventId ?? `${count} events`,
        },
        db,
      );
      return count;
    });
  }

  /** Sends a real, signed ping right now so the user sees the actual response. */
  async sendTest(user: AuthUser, id: string) {
    const endpoint = await this.findOwned(user, id);
    return this.dispatcher.deliver(
      {
        endpointId: endpoint.id,
        eventType: 'webhook.ping',
        payload: { endpointId: endpoint.id },
      },
      0,
    );
  }

  async logs(user: AuthUser, id: string) {
    await this.findOwned(user, id);
    return this.prisma.webhookDeliveryLog.findMany({
      where: { endpointId: id, isDeleted: false },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: DELIVERY_FIELDS,
    });
  }

  private async findOwned(user: AuthUser, id: string) {
    const endpoint = await this.prisma.webhookEndpoint.findFirst({
      where: { id, organizationId: user.orgId, isDeleted: false },
    });
    if (!endpoint) throw new NotFoundException(t('webhook.not_found'));
    return endpoint;
  }
}
