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
  ValidateBy,
} from 'class-validator';
import { Optional } from '../../../../../shared/http/validation';
import { t } from '../../../../../shared/i18n/translate';
import { parseCidr } from '../../../../../shared/net/ip-ranges';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const HTTP_METHODS = ['*', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** One address or range, or with `list` several of them separated by commas. */
const IsCidr = ({ list = false } = {}) =>
  ValidateBy({
    name: 'isCidr',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' &&
        (list ? value.split(',').filter((part) => part.trim()) : [value]).every(
          (part) => parseCidr(part) !== null,
        ),
      defaultMessage: () => t('gateway.cidr_format'),
    },
  });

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
  @Optional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ example: 'https://api.example.com/v1' })
  @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(500)
  baseUrl!: string;

  @ApiPropertyOptional({ default: 5000, minimum: 100, maximum: 30000 })
  @Optional()
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(30_000)
  timeoutMs!: number;

  @ApiPropertyOptional({
    default: 0,
    description: 'Cache successful GET responses (seconds, 0 = off)',
  })
  @Optional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(86_400)
  cacheTtlSeconds!: number;

  @ApiPropertyOptional({ default: 600 })
  @Optional()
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

export class UpdateUpstreamApiDto extends PartialType(UpstreamApiFields, {
  skipNullProperties: false,
}) {
  @ApiPropertyOptional()
  @Optional()
  @IsBoolean()
  isActive?: boolean;
}

// ---- API keys ------------------------------------------------------------------

class ApiKeyFields {
  @ApiProperty({ example: 'Production backend' })
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  keyName!: string;

  @ApiPropertyOptional({ type: [String], example: ['fx-rates'], description: 'Empty = every API' })
  @Optional()
  @IsArray()
  @ArrayMaxSize(50)
  @Matches(SLUG, { each: true })
  allowedApis!: string[];

  @ApiPropertyOptional({
    example: '203.0.113.0/24, 2001:db8::/32',
    description: 'Addresses or CIDR ranges, comma separated. Empty = every address',
  })
  @Optional()
  @Transform(trim)
  @IsCidr({ list: true })
  @MaxLength(1000)
  ipWhitelist?: string;

  @ApiPropertyOptional({ default: 60, minimum: 1, maximum: 100000 })
  @Optional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100_000)
  rateLimitPerMinute!: number;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    example: '2027-12-31T00:00:00.000Z',
    description: 'null = never expires',
  })
  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;
}

export class CreateApiKeyDto extends ApiKeyFields {
  allowedApis: string[] = [];
  rateLimitPerMinute = 60;
}

export class UpdateApiKeyDto extends PartialType(ApiKeyFields, { skipNullProperties: false }) {}

// ---- Firewall ------------------------------------------------------------------

export class CreateFirewallRuleDto {
  @ApiProperty({ enum: FirewallRuleType })
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsEnum(FirewallRuleType)
  ruleType!: FirewallRuleType;

  @ApiProperty({ example: '203.0.113.0/24' })
  @Transform(trim)
  @IsCidr()
  cidrIp!: string;

  @ApiPropertyOptional()
  @Optional()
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
  @Optional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(HTTP_METHODS)
  httpMethod: string = '*';

  @ApiPropertyOptional({ default: true })
  @Optional()
  @IsBoolean()
  isPiiMaskingEnabled: boolean = true;
}

export class ListPoliciesQuery {
  @ApiPropertyOptional()
  @Optional()
  @IsUUID()
  upstreamApiId?: string;
}

export class MaskPreviewDto {
  @ApiProperty({ example: '{"email":"nguyenvana@gmail.com","phone":"0988123456"}' })
  @IsString()
  @MaxLength(20_000)
  payload!: string;
}
