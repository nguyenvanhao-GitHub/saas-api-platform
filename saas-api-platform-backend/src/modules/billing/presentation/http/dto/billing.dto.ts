import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../../../shared/http/pagination.dto';
import { Optional } from '../../../../../shared/http/validation';
import { PlanType } from '../../../domain/pricing.rules';

export const PLAN_TYPES: PlanType[] = ['FIXED', 'METERED', 'TIERED'];
export const SUBSCRIPTION_STATUSES = ['ACTIVE', 'CANCELLED'] as const;
export const INVOICE_STATUSES = ['PENDING', 'PAID', 'CANCELLED', 'FAILED'] as const;
export const PAYMENT_STATUSES = [
  'SUCCESS',
  'DUPLICATE_PAYMENT',
  'REVIEW_REQUIRED',
  'APPLIED',
  'REFUNDED',
] as const;
/** Far above any real plan, and small enough for every money column. */
const MAX_USD = 1_000_000;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class ListSubscriptionsQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SUBSCRIPTION_STATUSES })
  @Optional()
  @IsIn(SUBSCRIPTION_STATUSES)
  status?: (typeof SUBSCRIPTION_STATUSES)[number];

  @ApiPropertyOptional({ description: 'Part of the customer name, slug or owner email' })
  @Optional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class ListInvoicesQuery extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: INVOICE_STATUSES })
  @Optional()
  @IsIn(INVOICE_STATUSES)
  status?: (typeof INVOICE_STATUSES)[number];

  @ApiPropertyOptional({
    description: 'Part of the invoice number, or of the customer name, slug or owner email',
  })
  @Optional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class CancelInvoiceDto {
  @ApiProperty({ example: 'Wrong plan', description: 'Shown to the customer' })
  @IsString()
  @Length(3, 255)
  reason!: string;
}

export class ListPaymentsQuery extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ['OPEN', 'ALL'],
    default: 'OPEN',
    description: 'OPEN lists only transfers that still need a decision',
  })
  @Optional()
  @IsIn(['OPEN', 'ALL'])
  view: 'OPEN' | 'ALL' = 'OPEN';
}

export class ResolvePaymentDto {
  @ApiProperty({
    enum: ['APPLY', 'REFUND'],
    description: 'APPLY marks the invoice paid; REFUND records that the money went back',
  })
  @IsIn(['APPLY', 'REFUND'])
  action!: 'APPLY' | 'REFUND';

  @ApiPropertyOptional({
    example: 'INV-2026-1234567890',
    description: 'Needed when the transfer named no invoice',
  })
  @Optional()
  @Transform(upper)
  @IsString()
  @MaxLength(64)
  invoiceNumber?: string;

  @ApiPropertyOptional()
  @Optional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class CalculateQuoteDto {
  @ApiProperty({ enum: PLAN_TYPES, default: 'TIERED' })
  @IsIn(PLAN_TYPES)
  planType!: PlanType;

  @ApiProperty({ example: 49 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(MAX_USD)
  basePriceUsd!: number;

  @ApiProperty({ example: 15000 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000_000)
  requestsUsed!: number;

  @ApiPropertyOptional({ example: 'WELCOME50' })
  @Optional()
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
  @Optional()
  @Transform(upper)
  @IsString()
  @MaxLength(32)
  couponCode?: string;
}

export class UpsertProductDto {
  @ApiPropertyOptional({ example: 'FX_RATES_PRO' })
  @Optional()
  @Transform(upper)
  @Matches(/^[A-Z0-9_]{3,64}$/)
  code?: string;

  @ApiProperty({ example: 'FX Rates Pro' })
  @IsString()
  @Length(2, 120)
  name!: string;

  @ApiPropertyOptional()
  @Optional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ example: 29 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_USD)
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
  @Max(MAX_USD)
  discountValue!: number;

  @ApiPropertyOptional({ default: 100 })
  @Optional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  maxUses: number = 100;

  @ApiPropertyOptional()
  @Optional()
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
  @Max(MAX_USD)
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
  @Max(999_999_999_999_999)
  amount!: number;

  @ApiProperty({ example: 'Thanh toan INV-2026-12345' })
  @IsString()
  @MaxLength(255)
  content!: string;

  @ApiPropertyOptional({ example: 'Vietcombank' })
  @Optional()
  @IsString()
  @MaxLength(100)
  bankName?: string;
}
