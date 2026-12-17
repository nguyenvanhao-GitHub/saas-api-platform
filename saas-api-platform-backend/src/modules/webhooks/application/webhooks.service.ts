import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WebhookEndpoint } from '@prisma/client';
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
  return { ...rest, secretPreview: `${secretKey.slice(0, 10)}••••` };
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
   * Queues `eventType` for every active endpoint of the organization subscribed to it
   * (or to `*`). Delivery is signed and retried in the background, so a slow
   * or failing receiver never blocks the business operation.
   */
  async publish(organizationId: string, eventType: WebhookEvent, payload: Record<string, unknown>) {
    const endpoints = await this.prisma.webhookEndpoint.findMany({
      where: { organizationId, status: 'ACTIVE', isDeleted: false },
      select: { id: true, events: true },
    });
    const subscribed = endpoints.filter((endpoint) => subscribesTo(endpoint.events, eventType));
    await Promise.all(
      subscribed.map((endpoint) =>
        this.dispatcher
          .enqueue({ endpointId: endpoint.id, eventType, payload })
          .catch((error: Error) =>
            this.logger.warn(
              `Webhook ${eventType} not queued for ${endpoint.id}: ${error.message}`,
            ),
          ),
      ),
    );
    return subscribed.length;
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
