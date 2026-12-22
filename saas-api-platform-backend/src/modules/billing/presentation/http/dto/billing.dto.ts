import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../../shared/http/pagination.dto';
import { PlanType } from '../../../domain/pricing.rules';

export const PLAN_TYPES: PlanType[] = ['FIXED', 'METERED', 'TIERED'];
export const SUBSCRIPTION_STATUSES = ['ACTIVE', 'CANCELLED'] as const;
export const INVOICE_STATUSES = ['PENDING', 'PAID', 'FAILED'] as const;
const upper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class ListSubscriptionsQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SUBSCRIPTION_STATUSES })
  @IsOptional()
  @IsIn(SUBSCRIPTION_STATUSES)
  status?: (typeof SUBSCRIPTION_STATUSES)[number];
}

export class ListInvoicesQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: INVOICE_STATUSES })
  @IsOptional()
  @IsIn(INVOICE_STATUSES)
  status?: (typeof INVOICE_STATUSES)[number];
}

export class CalculateQuoteDto {
  @ApiProperty({ enum: PLAN_TYPES, default: 'TIERED' })
  @IsIn(PLAN_TYPES)
  planType!: PlanType;

  @ApiProperty({ example: 49 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  basePriceUsd!: number;

  @ApiProperty({ example: 15000 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  requestsUsed!: number;

  @ApiPropertyOptional({ example: 'WELCOME50' })
  @IsOptional()
  @Transform(upper)
  @IsString()
  @MaxLength(32)
  couponCode?: string;
}

export class SubscribeDto {
  @ApiPropertyOptional({
    example: 'WELCOME50',
    description: 'Discounts the plan every month until it is cancelled',
  })
  @IsOptional()
  @Transform(upper)
  @IsString()
  @MaxLength(32)
  couponCode?: string;
}

export class UpsertProductDto {
  @ApiPropertyOptional({ example: 'FX_RATES_PRO' })
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z0-9_]{3,64}$/)
  code?: string;

  @ApiProperty({ example: 'FX Rates Pro' })
  @IsString()
  @Length(2, 120)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ example: 29 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  basePrice!: number;

  @ApiProperty({ enum: PLAN_TYPES })
  @IsIn(PLAN_TYPES)
  planType!: PlanType;

  @ApiProperty({ example: 60 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  rateLimitPerMinute!: number;
}

export class CreateCouponDto {
  @ApiProperty({ example: 'WELCOME50' })
  @Transform(upper)
  @Matches(/^[A-Z0-9_-]{3,32}$/)
  code!: string;

  @ApiProperty({ enum: ['PERCENTAGE', 'FIXED_AMOUNT'] })
  @IsIn(['PERCENTAGE', 'FIXED_AMOUNT'])
  discountType!: 'PERCENTAGE' | 'FIXED_AMOUNT';

  @ApiProperty({ example: 10 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  discountValue!: number;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxUses: number = 100;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class ValidateCouponDto {
  @ApiProperty({ example: 'WELCOME50' })
  @Transform(upper)
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 49 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  originalPrice!: number;
}

/** Payload a bank/aggregator (e.g. SePay, Casso) posts when a transfer lands. */
export class VietQrCallbackDto {
  @ApiProperty({ example: 'FT26349123456' })
  @IsString()
  @Length(4, 100)
  transactionReference!: string;

  @ApiProperty({ example: 508746, description: 'Amount received, in VND' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  amount!: number;

  @ApiProperty({ example: 'Thanh toan INV-2026-12345' })
  @IsString()
  @MaxLength(255)
  content!: string;

  @ApiPropertyOptional({ example: 'Vietcombank' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  bankName?: string;
}
