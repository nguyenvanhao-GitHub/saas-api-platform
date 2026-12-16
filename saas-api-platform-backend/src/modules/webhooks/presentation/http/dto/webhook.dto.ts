import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUrl, Matches, MaxLength } from 'class-validator';

export class CreateWebhookDto {
  @ApiProperty({ example: 'https://example.com/webhooks/saas' })
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(255)
  targetUrl!: string;

  @ApiPropertyOptional({ example: 'invoice.paid,ticket.sla_breached' })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z_.]+(,[a-z_.]+)*$/, {
    message: 'events là danh sách sự kiện, phân cách bằng dấu phẩy',
  })
  @MaxLength(255)
  events: string = 'invoice.paid';
}
