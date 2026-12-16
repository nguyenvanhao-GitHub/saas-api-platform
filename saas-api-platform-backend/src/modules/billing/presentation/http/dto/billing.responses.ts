import { ApiProperty } from '@nestjs/swagger';
import { PlanType } from '../../../domain/pricing.rules';
import { PLAN_TYPES } from './billing.dto';

/** Response shapes of the public billing endpoints, documented for generated clients. */
export class ProductResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'GROWTH' })
  code!: string;

  @ApiProperty({ example: 'Growth' })
  name!: string;

  @ApiProperty({ type: String, nullable: true })
  description!: string | null;

  @ApiProperty({ example: 49, description: 'Monthly base price in USD' })
  basePrice!: number;

  @ApiProperty({ enum: PLAN_TYPES })
  planType!: PlanType;

  @ApiProperty({ example: 600 })
  rateLimitPerMinute!: number;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class TierLineResponse {
  @ApiProperty({ example: 'Tier 2 (1,001 - 10,000)' })
  tier!: string;

  @ApiProperty({ example: 9000 })
  calls!: number;

  @ApiProperty({ example: 0.005 })
  unitPriceUsd!: number;

  @ApiProperty({ example: 45 })
  amountUsd!: number;
}

export class QuoteResponse {
  @ApiProperty({ enum: PLAN_TYPES })
  planType!: PlanType;

  @ApiProperty({ example: 49 })
  baseAmountUsd!: number;

  @ApiProperty({ example: 60 })
  overageAmountUsd!: number;

  @ApiProperty({ example: 109 })
  subtotalUsd!: number;

  @ApiProperty({ example: 54.5 })
  discountUsd!: number;

  @ApiProperty({ example: 5.45 })
  vatUsd!: number;

  @ApiProperty({ example: 59.95 })
  totalUsd!: number;

  @ApiProperty({ example: 1525728 })
  totalVnd!: number;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'WELCOME50',
    description: 'The coupon that was applied, or null when none was given or it is not usable',
  })
  appliedCouponCode!: string | null;

  @ApiProperty({ type: [TierLineResponse] })
  tierBreakdown!: TierLineResponse[];
}
