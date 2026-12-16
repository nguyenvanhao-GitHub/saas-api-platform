import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Only in-app delivery exists; other channels are accepted once they are built. */
export const ALERT_CHANNELS = ['IN_APP'] as const;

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
  @IsOptional()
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
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(10)
  zThreshold: number = 2;
}
