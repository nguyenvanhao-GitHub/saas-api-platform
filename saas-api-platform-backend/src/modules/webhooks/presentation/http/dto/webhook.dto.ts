import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsUrl, Matches, MaxLength } from 'class-validator';
import { Optional } from '../../../../../shared/http/validation';
import { EVENT_LIST_PATTERN, WEBHOOK_EVENTS } from '../../../domain/webhook-events';
import { t } from '../../../../../shared/i18n/translate';

export class CreateWebhookDto {
  @ApiProperty({ example: 'https://example.com/webhooks/saas' })
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(255)
  targetUrl!: string;

  @ApiPropertyOptional({
    example: 'invoice.paid,subscription.created',
    description: `Comma-separated list of: ${WEBHOOK_EVENTS.join(', ')}; or * for all events`,
  })
  @Optional()
  @IsString()
  @Matches(EVENT_LIST_PATTERN, {
    message: () => t('webhook.events_format', { events: WEBHOOK_EVENTS.join(', ') }),
  })
  @MaxLength(255)
  events: string = 'invoice.paid';
}
