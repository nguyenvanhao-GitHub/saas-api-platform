import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUrl, Matches, MaxLength } from 'class-validator';
import { EVENT_LIST_PATTERN, WEBHOOK_EVENTS } from '../../../domain/webhook-events';

export class CreateWebhookDto {
  @ApiProperty({ example: 'https://example.com/webhooks/saas' })
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(255)
  targetUrl!: string;

  @ApiPropertyOptional({
    example: 'invoice.paid,subscription.created',
    description: `Comma-separated list of: ${WEBHOOK_EVENTS.join(', ')}; or * for all events`,
  })
  @IsOptional()
  @IsString()
  @Matches(EVENT_LIST_PATTERN, {
    message: `events là * hoặc danh sách phân cách bằng dấu phẩy gồm: ${WEBHOOK_EVENTS.join(', ')}`,
  })
  @MaxLength(255)
  events: string = 'invoice.paid';
}
