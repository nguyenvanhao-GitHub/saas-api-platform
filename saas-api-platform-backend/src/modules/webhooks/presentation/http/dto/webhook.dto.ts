import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsString, IsUrl, Matches, MaxLength } from 'class-validator';
import { Optional } from '../../../../../shared/http/validation';
import {
  EVENT_LIST_PATTERN,
  normalizeEvents,
  WEBHOOK_EVENTS,
} from '../../../domain/webhook-events';
import { t } from '../../../../../shared/i18n/translate';

const eventList = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? normalizeEvents(value) : value;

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
  @Transform(eventList)
  @IsString()
  @Matches(EVENT_LIST_PATTERN, {
    message: () => t('webhook.events_format', { events: WEBHOOK_EVENTS.join(', ') }),
  })
  @MaxLength(255)
  events: string = 'invoice.paid';
}

export class UpdateWebhookDto {
  @ApiPropertyOptional({ example: 'https://example.com/webhooks/saas' })
  @Optional()
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(255)
  targetUrl?: string;

  @ApiPropertyOptional({ example: 'invoice.paid,subscription.created' })
  @Optional()
  @Transform(eventList)
  @IsString()
  @Matches(EVENT_LIST_PATTERN, {
    message: () => t('webhook.events_format', { events: WEBHOOK_EVENTS.join(', ') }),
  })
  @MaxLength(255)
  events?: string;

  @ApiPropertyOptional({ description: 'false pauses the endpoint: it gets no new events' })
  @Optional()
  @IsBoolean()
  isActive?: boolean;
}
