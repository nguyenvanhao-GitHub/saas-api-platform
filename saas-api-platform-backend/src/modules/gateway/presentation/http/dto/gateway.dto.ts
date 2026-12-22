import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { FirewallRuleType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { t } from '../../../../../shared/i18n/translate';

const CIDR_V4 = /^(\d{1,3}\.){3}\d{1,3}(\/(3[0-2]|[12]?\d))?$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HTTP_METHODS = ['*', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

// ---- Upstream APIs -----------------------------------------------------------

// PartialType copies property initializers, so defaults belong only to POST.
class UpstreamApiFields {
  @ApiProperty({ example: 'fx-rates', description: 'URL segment: /gw/{org}/{slug}/...' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Matches(SLUG, { message: () => t('gateway.slug_format') })
  @Length(2, 64)
  slug!: string;

  @ApiProperty({ example: 'Tỷ giá ngoại tệ' })
  @Transform(trim)
  @IsString()
  @Length(2, 120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ example: 'https://api.example.com/v1' })
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(500)
  baseUrl!: string;

  @ApiPropertyOptional({ default: 5000, minimum: 100, maximum: 30000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(30_000)
  timeoutMs!: number;

  @ApiPropertyOptional({
    default: 0,
    description: 'Cache successful GET responses (seconds, 0 = off)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(86_400)
  cacheTtlSeconds!: number;

  @ApiPropertyOptional({ default: 600 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  rateLimitPerMinute!: number;
}

export class CreateUpstreamApiDto extends UpstreamApiFields {
  timeoutMs = 5000;
  cacheTtlSeconds = 0;
  rateLimitPerMinute = 600;
}

export class UpdateUpstreamApiDto extends PartialType(UpstreamApiFields) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

// ---- API keys ------------------------------------------------------------------

export class CreateApiKeyDto {
  @ApiProperty({ example: 'Production backend' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  keyName!: string;

  @ApiPropertyOptional({ type: [String], example: ['fx-rates'], description: 'Empty = every API' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @Matches(SLUG, { each: true })
  allowedApis: string[] = [];

  @ApiPropertyOptional({ example: '203.0.113.0/24, 198.51.100.7' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  ipWhitelist?: string;

  @ApiPropertyOptional({ default: 60, minimum: 1, maximum: 100000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  rateLimitPerMinute: number = 60;

  @ApiPropertyOptional({ example: '2027-12-31T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

// ---- Firewall ------------------------------------------------------------------

export class CreateFirewallRuleDto {
  @ApiProperty({ enum: FirewallRuleType })
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsEnum(FirewallRuleType)
  ruleType!: FirewallRuleType;

  @ApiProperty({ example: '203.0.113.0/24' })
  @Transform(trim)
  @Matches(CIDR_V4, { message: () => t('gateway.cidr_format') })
  cidrIp!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;
}

// ---- Endpoint policies ---------------------------------------------------------------

export class CreateEndpointPolicyDto {
  @ApiProperty()
  @IsUUID()
  upstreamApiId!: string;

  @ApiProperty({ example: '/customers/*', description: '`*` = one segment, `**` = the rest' })
  @Matches(/^\/[A-Za-z0-9/_.*-]*$/)
  @MaxLength(255)
  endpointPath!: string;

  @ApiPropertyOptional({ enum: HTTP_METHODS, default: '*' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(HTTP_METHODS)
  httpMethod: string = '*';

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isPiiMaskingEnabled: boolean = true;
}

export class ListPoliciesQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  upstreamApiId?: string;
}

export class MaskPreviewDto {
  @ApiProperty({ example: '{"email":"nguyenvana@gmail.com","phone":"0988123456"}' })
  @IsString()
  @MaxLength(20_000)
  payload!: string;
}
