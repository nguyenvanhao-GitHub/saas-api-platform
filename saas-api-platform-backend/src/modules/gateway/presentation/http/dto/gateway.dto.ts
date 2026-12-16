import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FirewallRuleType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const CIDR_V4 = /^(\d{1,3}\.){3}\d{1,3}(\/(3[0-2]|[12]?\d))?$/;
const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

export class ExecuteQueryDto {
  @ApiPropertyOptional({ example: '/v1/finance/exchange-rates', default: '/v1/data/query' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Matches(/^\/[A-Za-z0-9/_.-]*$/)
  endpoint: string = '/v1/data/query';
}

export class CreateApiKeyDto {
  @ApiProperty({ example: 'Production backend' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  keyName!: string;

  @ApiPropertyOptional({ example: 'read:all,write:all' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  scopes?: string;

  @ApiPropertyOptional({ example: '203.0.113.0/24' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  ipWhitelist?: string;

  @ApiPropertyOptional({ default: 60, minimum: 1, maximum: 10000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  rateLimitPerMinute?: number;

  @ApiPropertyOptional({ example: '2027-12-31T00:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class CreateFirewallRuleDto {
  @ApiProperty({ enum: FirewallRuleType })
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsEnum(FirewallRuleType)
  ruleType!: FirewallRuleType;

  @ApiProperty({ example: '203.0.113.0/24' })
  @IsString()
  @Matches(CIDR_V4, { message: 'cidrIp phải là địa chỉ IPv4 hoặc dải CIDR hợp lệ' })
  cidrIp!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string;
}

export class CreateEndpointPolicyDto {
  @ApiProperty({ example: '/v1/finance/exchange-rates' })
  @IsString()
  @Matches(/^\/[A-Za-z0-9/_.:*-]*$/)
  @MaxLength(255)
  endpointPath!: string;

  @ApiPropertyOptional({ enum: HTTP_METHODS, default: 'GET' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  @IsIn(HTTP_METHODS)
  httpMethod: string = 'GET';

  @ApiPropertyOptional({ default: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  rateLimitPerMin: number = 60;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  burstCapacity: number = 10;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  jsonSchemaValidation?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPiiMaskingEnabled: boolean = false;
}

export class MaskPreviewDto {
  @ApiProperty({ example: '{"email":"nguyenvana@gmail.com","phone":"0988123456"}' })
  @IsString()
  @MaxLength(20000)
  payload!: string;
}
