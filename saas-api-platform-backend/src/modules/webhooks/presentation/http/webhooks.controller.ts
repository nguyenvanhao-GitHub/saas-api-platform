import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser, RequirePermission } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { ApiOkEnvelope } from '../../../../shared/http/openapi';
import { WebhooksService } from '../../application/webhooks.service';
import { CreateWebhookDto, UpdateWebhookDto } from './dto/webhook.dto';
import {
  FailedDeliveryResponse,
  ReplayResponse,
  WebhookDeliveryLogResponse,
  WebhookEndpointResponse,
  WebhookListItemResponse,
  WebhookWithSecretResponse,
} from './dto/webhook.responses';
import { t } from '../../../../shared/i18n/translate';

@ApiTags('Webhooks')
@ApiBearerAuth()
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Get('me')
  @RequirePermission('webhook:read')
  @ApiOperation({ summary: 'Webhook endpoints of the active organization' })
  @ApiOkEnvelope(WebhookListItemResponse, { isArray: true })
  async list(@CurrentUser() user: AuthUser) {
    return ok(await this.webhooks.list(user));
  }

  @Post()
  @RequirePermission('webhook:write')
  @ApiOperation({
    summary: 'Register an endpoint. Internal / private addresses are rejected.',
    description: 'The response carries the signing secret; it is not shown again.',
  })
  @ApiOkEnvelope(WebhookWithSecretResponse, { status: 201 })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateWebhookDto) {
    return ok(await this.webhooks.create(user, dto), t('webhook.created'));
  }

  @Patch(':id')
  @RequirePermission('webhook:write')
  @ApiOperation({ summary: 'Change the address or events, or pause it; the secret stays' })
  @ApiOkEnvelope(WebhookEndpointResponse)
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWebhookDto,
  ) {
    return ok(await this.webhooks.update(user, id, dto), t('webhook.updated'));
  }

  @Post(':id/rotate-secret')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('webhook:write')
  @ApiOperation({ summary: 'Replace the signing secret; the new one is shown once' })
  @ApiOkEnvelope(WebhookWithSecretResponse)
  async rotateSecret(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.webhooks.rotateSecret(user, id), t('webhook.secret_rotated'));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermission('webhook:write')
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.webhooks.remove(user, id);
  }

  @Post(':id/test')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('webhook:write')
  @ApiOperation({ summary: 'Send a real HMAC-signed ping and return the delivery result' })
  @ApiOkEnvelope(WebhookDeliveryLogResponse)
  async test(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const result = await this.webhooks.sendTest(user, id);
    return ok(result, t(result.success ? 'webhook.test_sent' : 'webhook.test_failed'));
  }

  @Get(':id/failed')
  @RequirePermission('webhook:read')
  @ApiOperation({ summary: 'The latest 100 events that could not be delivered' })
  @ApiOkEnvelope(FailedDeliveryResponse, { isArray: true })
  async failed(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.webhooks.failed(user, id));
  }

  @Post(':id/replay')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('webhook:write')
  @ApiOperation({ summary: 'Send every event that could not be delivered again' })
  @ApiOkEnvelope(ReplayResponse)
  async replayAll(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok({ count: await this.webhooks.replay(user, id) }, t('webhook.replayed'));
  }

  @Post(':id/replay/:eventId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermission('webhook:write')
  @ApiOperation({ summary: 'Send one event again; its id stays the same' })
  async replay(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ) {
    await this.webhooks.replay(user, id, eventId);
  }

  @Get(':id/logs')
  @RequirePermission('webhook:read')
  @ApiOperation({ summary: 'The latest 50 delivery attempts' })
  @ApiOkEnvelope(WebhookDeliveryLogResponse, { isArray: true })
  async logs(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.webhooks.logs(user, id));
  }
}
