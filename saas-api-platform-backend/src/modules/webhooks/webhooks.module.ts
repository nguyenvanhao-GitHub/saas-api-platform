import { Module } from '@nestjs/common';
import { WebhooksService } from './application/webhooks.service';
import { WebhookDispatcher } from './infrastructure/webhook-dispatcher';
import { WebhooksController } from './presentation/http/webhooks.controller';

@Module({
  controllers: [WebhooksController],
  providers: [WebhooksService, WebhookDispatcher],
  exports: [WebhookDispatcher, WebhooksService],
})
export class WebhooksModule {}
