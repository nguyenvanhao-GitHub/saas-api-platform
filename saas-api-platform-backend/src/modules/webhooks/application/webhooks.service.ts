import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { Prisma, WebhookEndpoint } from '@prisma/client';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import {
  assertSafeUrl,
  parseHostList,
  UnsafeDestinationError,
} from '../../../shared/net/safe-http';
import { generateSecretKey } from '../../../shared/utils/crypto.util';
import { subscribesTo, WebhookEvent } from '../domain/webhook-events';
import { WebhookDispatcher } from '../infrastructure/webhook-dispatcher';
import { CreateWebhookDto } from '../presentation/http/dto/webhook.dto';
import { t } from '../../../shared/i18n/translate';

export type WebhookEndpointView = Omit<WebhookEndpoint, 'secretKey' | 'userId' | 'isDeleted'> & {
  secretPreview: string;
};

/**
 * The signing secret has to be stored readable (it signs every delivery), so
 * the API treats it like an API key: shown once, on creation or rotation, and
 * only a short prefix afterwards.
 */
export function toWebhookView(endpoint: WebhookEndpoint): WebhookEndpointView {
  const { secretKey, userId: _userId, isDeleted: _isDeleted, ...rest } = endpoint;
  return { ...rest, secretPreview: `${secretKey.length <= 10 ? '' : secretKey.slice(0, 10)}••••` };
}

@Injectable()
export class WebhooksService {
  private readonly policy;
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatcher: WebhookDispatcher,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.policy = {
      allowPrivateHosts: parseHostList(config.get<string>('OUTBOUND_ALLOW_PRIVATE_HOSTS')),
      allowHttp: config.get<string>('NODE_ENV') !== 'production',
    };
  }

  async list(user: AuthUser): Promise<WebhookEndpointView[]> {
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: { organizationId: user.orgId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
    return endpoints.map(toWebhookView);
  }

  async create(user: AuthUser, dto: CreateWebhookDto) {
    try {
      await assertSafeUrl(dto.targetUrl, this.policy);
    } catch (error) {
      if (error instanceof UnsafeDestinationError) throw new BadRequestException(error.message);
      throw error;
    }
    const secret = generateSecretKey('whsec_');
    const endpoint = await this.prisma.webhookEndpoint.create({
      data: {
        organizationId: user.orgId,
        userId: user.userId,
        targetUrl: dto.targetUrl,
        secretKey: secret,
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
    return { ...toWebhookView(endpoint), secret };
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
      data: { secretKey: secret, updatedBy: user.email },
    });
    await this.audit.record(user, {
      action: 'WEBHOOK_SECRET_ROTATED',
      resourceType: 'WEBHOOK',
      resourceId: id,
      description: endpoint.targetUrl,
    });
    return { ...toWebhookView(endpoint), secret };
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    const endpoint = await this.findOwned(user, id);
    await this.prisma.webhookEndpoint.update({ where: { id }, data: { isDeleted: true } });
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
      where: { sentAt: null, nextAttempt: { lte: now }, attempts: { lt: 5 } },
      orderBy: { nextAttempt: 'asc' },
      take: 10,
    });
    await Promise.all(
      due.map(async (event) => {
        const lease = await this.prisma.webhookOutbox.updateMany({
          where: {
            id: event.id,
            sentAt: null,
            nextAttempt: { lte: now },
            attempts: event.attempts,
          },
          data: { nextAttempt: new Date(Date.now() + 60000) },
        });
        if (!lease.count) return;
        const endpoint = await this.prisma.webhookEndpoint.findFirst({
          where: { id: event.endpointId, isDeleted: false, status: 'ACTIVE' },
        });
        let sent = false;
        if (endpoint && subscribesTo(endpoint.events, event.eventType as WebhookEvent)) {
          try {
            const result = await this.dispatcher.deliver(
              {
                eventId: event.id,
                endpointId: event.endpointId,
                eventType: event.eventType,
                payload: event.payload as Record<string, unknown>,
              },
              event.attempts,
            );
            sent = result.success;
          } catch {
            this.logger.warn('Webhook delivery failed: ' + event.id);
          }
        }
        const attempts = endpoint ? event.attempts + 1 : 5;
        await this.prisma.webhookOutbox.updateMany({
          where: { id: event.id, attempts: event.attempts, sentAt: null },
          data: {
            attempts,
            sentAt: sent ? new Date() : null,
            nextAttempt: new Date(Date.now() + 1000 * 2 ** attempts),
          },
        });
        if (!sent && attempts >= 5) this.logger.error('Webhook needs review: ' + event.id);
      }),
    );
  }

  async failed(user: AuthUser, endpointId: string) {
    await this.findOwned(user, endpointId);
    return this.prisma.webhookOutbox.findMany({
      where: { endpointId, sentAt: null, attempts: { gte: 5 } },
      select: { id: true, eventType: true, attempts: true },
      take: 100,
      orderBy: { nextAttempt: 'desc' },
    });
  }

  async replay(user: AuthUser, endpointId: string, eventId: string) {
    const endpoint = await this.findOwned(user, endpointId);
    if (endpoint.status !== 'ACTIVE') throw new BadRequestException();
    await this.prisma.$transaction(async (db) => {
      const changed = await db.webhookOutbox.updateMany({
        where: { id: eventId, endpointId, sentAt: null, attempts: { gte: 5 } },
        data: { attempts: 0, nextAttempt: new Date() },
      });
      if (!changed.count) throw new NotFoundException();
      await this.audit.record(
        user,
        {
          action: 'WEBHOOK_REPLAY',
          resourceType: 'WEBHOOK',
          resourceId: endpointId,
          description: eventId,
        },
        db,
      );
    });
  }

  /** Sends a real, signed ping right now so the user sees the actual response. */
  async sendTest(user: AuthUser, id: string) {
    const endpoint = await this.findOwned(user, id);
    return this.dispatcher.deliver(
      {
        endpointId: endpoint.id,
        eventType: 'webhook.ping',
        payload: { endpointId: endpoint.id, sentAt: new Date().toISOString() },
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
