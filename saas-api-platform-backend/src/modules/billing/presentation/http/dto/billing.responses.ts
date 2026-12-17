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

/** The member who subscribed or issued the invoice. */
export class PublicUserResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'dev@saas-platform.com' })
  email!: string;

  @ApiProperty({ example: 'Dev Nguyen' })
  fullName!: string;
}

/** A plan the organization subscribes to. */
export class SubscriptionResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  organizationId!: string;

  @ApiProperty({ format: 'uuid', description: 'Member who subscribed' })
  userId!: string;

  @ApiProperty({ format: 'uuid' })
  productId!: string;

  @ApiProperty({ enum: ['ACTIVE', 'CANCELLED'] })
  status!: 'ACTIVE' | 'CANCELLED';

  @ApiProperty({ example: 0 })
  totalRequestsUsed!: number;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: ProductResponse })
  product!: ProductResponse;

  @ApiProperty({ type: PublicUserResponse })
  user!: PublicUserResponse;
}

export const INVOICE_STATUSES = ['PENDING', 'PAID', 'FAILED'] as const;

/** An invoice of the organization; `amount` includes VAT. */
export class InvoiceResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'INV-20261217-AB12CD' })
  invoiceNumber!: string;

  @ApiProperty({ format: 'uuid' })
  organizationId!: string;

  @ApiProperty({ format: 'uuid', description: 'Member who issued it' })
  userId!: string;

  @ApiProperty({ example: 96.8, description: 'USD, VAT included' })
  amount!: number;

  @ApiProperty({ type: String, nullable: true, example: '/api/v1/invoices/{id}/pdf' })
  s3PdfUrl!: string | null;

  @ApiProperty({ enum: INVOICE_STATUSES })
  status!: (typeof INVOICE_STATUSES)[number];

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: PublicUserResponse })
  user!: PublicUserResponse;
}

/** Bank transfer details and QR image for one invoice. */
export class VietQrResponse {
  @ApiProperty()
  invoiceNumber!: string;

  @ApiProperty({ example: 96.8 })
  amountUsd!: number;

  @ApiProperty({ example: 2468400 })
  amountVnd!: number;

  @ApiProperty({ example: '970422' })
  bankId!: string;

  @ApiProperty({ example: 'MB Bank' })
  bankName!: string;

  @ApiProperty()
  accountNumber!: string;

  @ApiProperty()
  accountHolderName!: string;

  @ApiProperty({ description: 'Transfer content to match the payment to the invoice' })
  transferMemo!: string;

  @ApiProperty({ format: 'uri' })
  qrImageUrl!: string;

  @ApiProperty({ description: 'True when payments run in sandbox mode (demo)' })
  sandbox!: boolean;
}
