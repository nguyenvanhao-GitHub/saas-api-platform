import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { AUDIT_ACTIONS, AuditAction } from '../../../../../shared/audit/audit-actions';
import { PaginationQueryDto } from '../../../../../shared/http/pagination.dto';
import { Optional } from '../../../../../shared/http/validation';

/** Only in-app delivery exists; other channels are accepted once they are built. */
export const ALERT_CHANNELS = ['IN_APP'] as const;

export class ListAuditLogsQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AUDIT_ACTIONS })
  @Optional()
  @IsIn(AUDIT_ACTIONS)
  action?: AuditAction;

  @ApiPropertyOptional({ description: 'Part of the account email or the description' })
  @Optional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  search?: string;
}

export const TRACE_OUTCOMES = ['SUCCESS', 'ERROR'] as const;

export class ListTracesQuery {
  @ApiPropertyOptional({ enum: TRACE_OUTCOMES, description: 'ERROR is a status of 400 or more' })
  @Optional()
  @IsIn(TRACE_OUTCOMES)
  outcome?: (typeof TRACE_OUTCOMES)[number];

  @ApiPropertyOptional({ description: 'Part of the path, or a whole trace id' })
  @Optional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(255)
  search?: string;

  @ApiPropertyOptional({
    format: 'date-time',
    description: 'Only calls before this moment: the time of the last one shown, for older ones',
  })
  @Optional()
  @IsISO8601({ strict: true })
  before?: string;
}

export class CreateUsageAlertDto {
  @ApiProperty({ default: 80, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  thresholdPercentage: number = 80;

  @ApiProperty({ enum: ALERT_CHANNELS, default: 'IN_APP' })
  @IsIn(ALERT_CHANNELS)
  channel: (typeof ALERT_CHANNELS)[number] = 'IN_APP';

  @ApiPropertyOptional({ example: 'ops@example.com' })
  @Optional()
  @IsString()
  @MaxLength(500)
  destination?: string;
}

export class DetectAnomaliesDto {
  @ApiProperty({ type: [Number], example: [20, 22, 19, 21, 180] })
  @IsArray()
  @ArrayMaxSize(10000)
  @IsNumber({}, { each: true })
  latenciesMs!: number[];

  @ApiPropertyOptional({ default: 2 })
  @Optional()
  @IsNumber()
  @Min(0.5)
  @Max(10)
  zThreshold: number = 2;
}
