import { ApiProperty } from '@nestjs/swagger';

/** An API key as listed; the key itself is never returned again after creation. */
export class ApiKeyResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  organizationId!: string;

  @ApiProperty({ format: 'uuid', description: 'Member who created the key' })
  userId!: string;

  @ApiProperty({ example: 'Production backend' })
  keyName!: string;

  @ApiProperty({ example: 'sk_live_a1b2' })
  keyPrefix!: string;

  @ApiProperty({ example: 'sk_live_a1b2••••••••' })
  maskedKey!: string;

  @ApiProperty({ type: [String], description: 'API slugs this key may call; empty = all' })
  allowedApis!: string[];

  @ApiProperty({ type: String, nullable: true, example: '203.0.113.0/24' })
  ipWhitelist!: string | null;

  @ApiProperty({ example: 60 })
  rateLimitPerMinute!: number;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  expiresAt!: string | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastUsedAt!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: String, nullable: true })
  createdBy!: string | null;
}

/** Only the create response carries the plaintext key, exactly once. */
export class CreatedApiKeyResponse extends ApiKeyResponse {
  @ApiProperty({ example: 'sk_live_a1b2c3d4e5f6...' })
  apiKey!: string;
}
