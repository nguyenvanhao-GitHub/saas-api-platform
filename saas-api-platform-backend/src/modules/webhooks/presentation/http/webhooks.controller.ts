import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser, RequirePermission } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { ApiOkEnvelope } from '../../../../shared/http/openapi';
import { WebhooksService } from '../../application/webhooks.service';
import { CreateWebhookDto } from './dto/webhook.dto';
import {
  FailedDeliveryResponse,
  WebhookDeliveryLogResponse,
  WebhookEndpointResponse,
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
  @ApiOkEnvelope(WebhookEndpointResponse, { isArray: true })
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
    return ok(await this.webhooks.sendTest(user, id), t('webhook.test_sent'));
  }

  @Get(':id/failed')
  @RequirePermission('webhook:read')
  @ApiOkEnvelope(FailedDeliveryResponse, { isArray: true })
  async failed(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.webhooks.failed(user, id));
  }

  @Post(':id/replay/:eventId')
  @HttpCode(204)
  @RequirePermission('webhook:write')
  async replay(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
  ) {
    await this.webhooks.replay(user, id, eventId);
  }
  @Get(':id/logs')
  @RequirePermission('webhook:read')
  @ApiOkEnvelope(WebhookDeliveryLogResponse, { isArray: true })
  async logs(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.webhooks.logs(user, id));
  }
}
