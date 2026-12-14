import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthUserPayload,
  CurrentUser,
  JwtAuthGuard,
} from '../../core/auth/auth-guards';
import { ok } from '../../core/http/api-response';
import { PrismaService } from '../../core/prisma/prisma.service';
import { WebhookQueueService } from '../../core/queue/webhook-queue.service';
import { generateSecretKey } from '../../core/utils/crypto.util';

@ApiTags('Webhooks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly webhookQueue: WebhookQueueService,
  ) {}

  @Get('me')
  @ApiOperation({ summary: 'List current user webhook endpoints' })
  async list(@CurrentUser() user: AuthUserPayload) {
    const items = await this.prisma.webhookEndpoint.findMany({
      where: { userId: user.userId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
    return ok(items);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new webhook endpoint with HMAC secret' })
  async create(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: { targetUrl: string; events?: string },
  ) {
    const created = await this.prisma.webhookEndpoint.create({
      data: {
        userId: user.userId,
        targetUrl: body.targetUrl,
        secretKey: generateSecretKey('whsec_demo_'),
        events: body.events || 'invoice.paid,subscription.created',
        status: 'ACTIVE',
        createdBy: user.email,
      },
    });
    return ok(created, 'Đăng ký Webhook thành công');
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a webhook endpoint' })
  async remove(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    const existing = await this.prisma.webhookEndpoint.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('Webhook không tồn tại');
    await this.prisma.webhookEndpoint.update({
      where: { id },
      data: { isDeleted: true },
    });
  }

  @Post(':id/test')
  @ApiOperation({
    summary: 'Dispatch a signed HMAC-SHA256 test webhook via Bull Queue',
  })
  async test(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    const endpoint = await this.prisma.webhookEndpoint.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!endpoint) throw new NotFoundException('Webhook không tồn tại');

    const log = await this.webhookQueue.processDispatch({
      endpointId: endpoint.id,
      targetUrl: endpoint.targetUrl,
      secretKey: endpoint.secretKey,
      eventType: 'webhook.ping',
      payload: {
        event: 'webhook.ping',
        endpointId: endpoint.id,
        timestamp: new Date().toISOString(),
        message: 'HMAC-SHA256 signed test dispatch from NestJS Bull Queue',
      },
    });
    return ok(log, 'Đã gửi sự kiện kiểm thử Webhook');
  }

  @Get(':id/logs')
  @ApiOperation({ summary: 'Get webhook delivery logs' })
  async logs(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    const endpoint = await this.prisma.webhookEndpoint.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!endpoint) throw new NotFoundException('Webhook không tồn tại');

    const logs = await this.prisma.webhookDeliveryLog.findMany({
      where: { endpointId: id, isDeleted: false },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return ok(logs);
  }
}
