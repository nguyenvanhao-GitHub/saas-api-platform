import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** A webhook endpoint as listed: the signing secret is never part of it. */
export class WebhookEndpointResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  organizationId!: string;

  @ApiProperty({ example: 'https://example.com/webhooks/saas' })
  targetUrl!: string;

  @ApiProperty({ example: 'invoice.paid,subscription.created' })
  events!: string;

  @ApiProperty({ enum: ['ACTIVE', 'PAUSED'] })
  status!: 'ACTIVE' | 'PAUSED';

  @ApiProperty({
    example: 'whsec_3f9a••••',
    description: 'First characters of the signing secret, to tell endpoints apart',
  })
  secretPreview!: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'dev@acme.test' })
  createdBy!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

/** An endpoint in the list. */
export class WebhookListItemResponse extends WebhookEndpointResponse {
  @ApiProperty({ example: 0, description: 'Events that could not be delivered' })
  failedEvents!: number;
}

/** Returned once, when an endpoint is created or its secret is rotated. */
export class WebhookWithSecretResponse extends WebhookEndpointResponse {
  @ApiProperty({
    example: 'whsec_3f9a…',
    description: 'Full signing secret. Shown only in this response; store it now.',
  })
  secret!: string;
}

export class WebhookDeliveryLogResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'invoice.paid' })
  eventType!: string;

  @ApiProperty({ description: 'JSON body that was sent' })
  payload!: string;

  @ApiProperty({ type: Number, nullable: true, example: 200 })
  responseStatus!: number | null;

  @ApiProperty({ type: String, nullable: true })
  responseBody!: string | null;

  @ApiProperty({ example: 42 })
  latencyMs!: number;

  @ApiProperty({ example: 0 })
  retryCount!: number;

  @ApiProperty({ example: 'DELIVERED' })
  status!: string;

  @ApiProperty()
  success!: boolean;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class FailedDeliveryResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ example: 'invoice.paid' }) eventType!: string;
  @ApiProperty({ example: 8 }) attempts!: number;
  @ApiProperty({ format: 'date-time', description: 'When the event happened' }) createdAt!: string;
  @ApiProperty({ format: 'date-time', description: 'When sending was given up' }) failedAt!: string;
}

export class ReplayResponse {
  @ApiProperty({ example: 3, description: 'Events that will be sent again' }) count!: number;
}
