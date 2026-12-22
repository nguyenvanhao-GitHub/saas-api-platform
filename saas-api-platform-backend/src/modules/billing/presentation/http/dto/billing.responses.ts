import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PlanType } from '../../../domain/pricing.rules';
import { INVOICE_STATUSES, PLAN_TYPES, SUBSCRIPTION_STATUSES } from './billing.dto';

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

  @ApiProperty({ enum: SUBSCRIPTION_STATUSES })
  status!: (typeof SUBSCRIPTION_STATUSES)[number];

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  cancelledAt!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'WELCOME50',
    description:
      'Coupon redeemed for this plan; it applies every month until the plan is cancelled',
  })
  couponCode!: string | null;

  @ApiProperty({ enum: ['PERCENTAGE', 'FIXED_AMOUNT', null], nullable: true, type: String })
  couponDiscountType!: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;

  @ApiProperty({ type: Number, nullable: true, example: 50 })
  couponDiscountValue!: number | null;

  @ApiProperty({ example: 0 })
  totalRequestsUsed!: number;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: ProductResponse })
  product!: ProductResponse;

  @ApiProperty({ type: PublicUserResponse })
  user!: PublicUserResponse;
}

/** An invoice of the organization; `amount` includes VAT. */
export class InvoiceResponse {
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) periodStart!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) periodEnd!: string | null;
  @ApiProperty({ type: Number, nullable: true }) amountVnd!: number | null;
  @ApiProperty({ type: 'object', nullable: true, additionalProperties: true }) breakdown!: Record<
    string,
    unknown
  > | null;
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

/** The customer behind a plan or an invoice, for the administrator's lists. */
export class CustomerOrganizationResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Acme' })
  name!: string;

  @ApiProperty({ example: 'acme-1a2b3c' })
  slug!: string;
}

export class AdminSubscriptionResponse extends SubscriptionResponse {
  @ApiProperty({ type: CustomerOrganizationResponse })
  organization!: CustomerOrganizationResponse;
}

export class AdminInvoiceResponse extends InvoiceResponse {
  @ApiProperty({ type: CustomerOrganizationResponse })
  organization!: CustomerOrganizationResponse;
}

/** Bank transfer details and QR image for one invoice. */
export class VietQrResponse {
  @ApiProperty()
  invoiceNumber!: string;

  @ApiProperty({ example: 96.8 })
  amountUsd!: number;

  @ApiProperty({ example: 2468400 })
  amountVnd!: number;

  @ApiPropertyOptional({ example: '970422' })
  bankId?: string;

  @ApiPropertyOptional({ example: 'MB Bank' })
  bankName?: string;

  @ApiPropertyOptional()
  accountNumber?: string;

  @ApiPropertyOptional()
  accountHolderName?: string;

  @ApiProperty({ description: 'Transfer content to match the payment to the invoice' })
  transferMemo!: string;

  @ApiPropertyOptional({ format: 'uri' })
  qrImageUrl?: string;

  @ApiProperty({ description: 'True when payments run in sandbox mode (demo)' })
  sandbox!: boolean;
}

export class SandboxResponse {
  @ApiProperty() enabled!: boolean;
}
export class DailyUsageResponse {
  @ApiProperty() day!: string;
  @ApiProperty() delivered!: number;
  @ApiProperty() cached!: number;
  @ApiProperty() pending!: number;
  @ApiProperty() aborted!: number;
}
export class SettlementResponse {
  @ApiProperty() transactionId!: string;
  @ApiProperty() transactionReference!: string;
  @ApiProperty() invoiceId!: string;
  @ApiProperty() amount!: number;
  @ApiProperty() currency!: string;
  @ApiProperty() status!: string;
  @ApiProperty() duplicate!: boolean;
}
