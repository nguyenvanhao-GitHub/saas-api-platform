import { ApiProperty } from '@nestjs/swagger';
import { FirewallRuleType } from '@prisma/client';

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

/** An API that the organization put behind the gateway. */
export class UpstreamApiResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'fx-rates', description: 'URL segment: /gw/{org}/{slug}/...' })
  slug!: string;

  @ApiProperty({ example: 'FX rates' })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({ example: 'https://api.example.com/v1' })
  baseUrl!: string;

  @ApiProperty({ example: 5000 })
  timeoutMs!: number;

  @ApiProperty({
    example: 30,
    description: 'Successful GET responses are cached this long (seconds, 0 = off)',
  })
  cacheTtlSeconds!: number;

  @ApiProperty({ example: 600, description: 'Caps the limit of each key on this API' })
  rateLimitPerMinute!: number;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

/** An API in the list. */
export class UpstreamApiListItemResponse extends UpstreamApiResponse {
  @ApiProperty({ example: '/gw/acme/fx-rates', description: 'Where customers call it' })
  gatewayPath!: string;
}

/** An address or range that the gateway refuses or lets in. */
export class FirewallRuleResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    enum: FirewallRuleType,
    description: 'DENY wins. With an active ALLOW rule, addresses that match none are refused',
  })
  ruleType!: FirewallRuleType;

  @ApiProperty({ example: '203.0.113.0/24' })
  cidrIp!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty({ example: 42, description: 'Requests refused by this rule; DENY rules only' })
  blockedHits!: number;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

/** Whether personal data is masked on the matching paths of one API. */
export class EndpointPolicyResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  upstreamApiId!: string;

  @ApiProperty({ example: '/customers/*', description: '`*` = one segment, `**` = the rest' })
  endpointPath!: string;

  @ApiProperty({
    enum: ['*', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    description: '`*` = every method',
  })
  httpMethod!: '*' | 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

  @ApiProperty()
  isPiiMaskingEnabled!: boolean;

  @ApiProperty()
  isActive!: boolean;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

/** The API a policy belongs to. */
export class PolicyApiResponse {
  @ApiProperty({ example: 'crm' })
  slug!: string;

  @ApiProperty({ example: 'Customer directory' })
  name!: string;
}

/** A policy in the list. */
export class EndpointPolicyListItemResponse extends EndpointPolicyResponse {
  @ApiProperty({ type: PolicyApiResponse })
  upstreamApi!: PolicyApiResponse;
}

/** What masking makes of a sample text. */
export class MaskPreviewResponse {
  @ApiProperty({ example: '{"email":"nguyenvana@gmail.com"}', description: 'The text as sent' })
  raw!: string;

  @ApiProperty({ example: '{"email":"ng***@gmail.com"}' })
  masked!: string;
}

/** Calls to one API. */
export class ApiUsageResponse {
  @ApiProperty({ example: 'fx-rates' })
  slug!: string;

  @ApiProperty({ example: 'FX rates' })
  name!: string;

  @ApiProperty({ example: 1200 })
  calls!: number;

  @ApiProperty({ example: 3, description: 'Answers with status 500 or higher' })
  errors!: number;

  @ApiProperty({ example: 180 })
  p95LatencyMs!: number;
}

/** Traffic of the organization in the last `windowHours`. */
export class UsageSummaryResponse {
  @ApiProperty({ example: 24 })
  windowHours!: number;

  @ApiProperty({ example: 1200 })
  totalRequests!: number;

  @ApiProperty({ example: 14 })
  requestsLastMinute!: number;

  @ApiProperty({ example: 98.75, description: 'Percentage of answers with status below 400' })
  successRate!: number;

  @ApiProperty({ example: 9, description: 'Answers with status 429' })
  rateLimited!: number;

  @ApiProperty({ example: 3, description: 'Answers with status 500 or higher' })
  serverErrors!: number;

  @ApiProperty({ example: 42 })
  avgLatencyMs!: number;

  @ApiProperty({ example: 180 })
  p95LatencyMs!: number;

  @ApiProperty({ example: 2, description: 'Keys that are not paused, expired ones included' })
  activeApiKeys!: number;

  @ApiProperty({ example: 3, description: 'APIs of the organization, paused ones included' })
  upstreamApis!: number;

  @ApiProperty({ type: [ApiUsageResponse], description: 'The API with the most calls first' })
  perApi!: ApiUsageResponse[];
}
