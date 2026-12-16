import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import {
  assertSafeUrl,
  parseHostList,
  UnsafeDestinationError,
} from '../../../shared/net/safe-http';
import { generateSecretKey } from '../../../shared/utils/crypto.util';
import { WebhookDispatcher } from '../infrastructure/webhook-dispatcher';
import { CreateWebhookDto } from '../presentation/http/dto/webhook.dto';

@Injectable()
export class WebhooksService {
  private readonly policy;

  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatcher: WebhookDispatcher,
    config: ConfigService,
  ) {
    this.policy = {
      allowPrivateHosts: parseHostList(config.get<string>('OUTBOUND_ALLOW_PRIVATE_HOSTS')),
      allowHttp: config.get<string>('NODE_ENV') !== 'production',
    };
  }

  list(user: AuthUser) {
    return this.prisma.webhookEndpoint.findMany({
      where: { userId: user.userId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(user: AuthUser, dto: CreateWebhookDto) {
    try {
      await assertSafeUrl(dto.targetUrl, this.policy);
    } catch (error) {
      if (error instanceof UnsafeDestinationError) throw new BadRequestException(error.message);
      throw error;
    }
    return this.prisma.webhookEndpoint.create({
      data: {
        userId: user.userId,
        targetUrl: dto.targetUrl,
        secretKey: generateSecretKey('whsec_'),
        events: dto.events,
        createdBy: user.email,
      },
    });
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    await this.findOwned(user, id);
    await this.prisma.webhookEndpoint.update({ where: { id }, data: { isDeleted: true } });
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
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!endpoint) throw new NotFoundException('Webhook không tồn tại');
    return endpoint;
  }
}
