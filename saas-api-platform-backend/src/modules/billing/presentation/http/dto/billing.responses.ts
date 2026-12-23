import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PlanType } from '../../../domain/pricing.rules';
import {
  INVOICE_STATUSES,
  PAYMENT_STATUSES,
  PLAN_TYPES,
  SUBSCRIPTION_STATUSES,
} from './billing.dto';

/** Response shapes of the billing endpoints, documented for generated clients. */
export class PlanResponse {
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

export class UsageTierResponse {
  @ApiProperty({ example: 'TIERED_2', description: 'Stable name, for translations' })
  code!: string;

  @ApiProperty({ example: 'Tier 2 (1,001 - 10,000)' })
  label!: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 10000,
    description: 'Last call of the month at this price; null for the open-ended tier',
  })
  upTo!: number | null;

  @ApiProperty({ example: 0.005 })
  unitPriceUsd!: number;
}

export class ProductResponse extends PlanResponse {
  @ApiProperty({ type: [UsageTierResponse], description: 'Price of each call of the month' })
  usageTiers!: UsageTierResponse[];
}

export class TierLineResponse {
  @ApiProperty({ example: 'TIERED_2', description: 'Stable name, for translations' })
  code!: string;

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

  @ApiProperty({ example: 49, description: 'Monthly price agreed at purchase, in USD' })
  basePrice!: number;

  @ApiProperty({ enum: PLAN_TYPES })
  planType!: PlanType;

  @ApiProperty({ example: 600 })
  rateLimitPerMinute!: number;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: PlanResponse, description: 'The plan as it is sold today' })
  product!: PlanResponse;

  @ApiProperty({ type: PublicUserResponse })
  user!: PublicUserResponse;
}

/** What one plan costs in a month. Invoices issued before proration lack some fields. */
export class InvoiceLineResponse {
  @ApiProperty({ format: 'uuid' })
  subscriptionId!: string;

  @ApiPropertyOptional({ example: 'Growth' })
  product?: string;

  @ApiProperty({ enum: PLAN_TYPES })
  planType!: PlanType;

  @ApiPropertyOptional({ format: 'date-time', description: 'The plan was held from here' })
  from?: string;

  @ApiPropertyOptional({ format: 'date-time', description: 'to here (exclusive)' })
  to?: string;

  @ApiPropertyOptional({ example: 0.5, description: 'Part of the month the plan was held' })
  share?: number;

  @ApiProperty({ example: 15000, description: 'Calls this plan covers' })
  units!: number;

  @ApiProperty({ example: '49.00' })
  basePrice!: string;

  @ApiProperty({ example: 109 })
  subtotal!: number;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'WELCOME50' })
  couponCode?: string | null;

  @ApiPropertyOptional({ example: 54.5 })
  discount?: number;

  @ApiProperty({ type: [TierLineResponse] })
  tiers!: TierLineResponse[];
}

export class InvoiceBreakdownResponse {
  @ApiProperty({ type: [InvoiceLineResponse] })
  items!: InvoiceLineResponse[];

  @ApiProperty({ description: 'Every successful call of the month' })
  requests!: number;

  @ApiPropertyOptional({ description: 'The calls that count towards the tiers' })
  billableRequests?: number;

  @ApiProperty({ example: 25450, description: 'VND for one USD' })
  rate!: number;

  @ApiProperty({ example: 0.1 })
  vat!: number;

  @ApiProperty({ example: 'delivered-2xx-prorated-v2' })
  policy!: string;
}

/** The invoice of the running month so far, if the plans stay as they are. */
export class InvoiceEstimateResponse {
  @ApiProperty({ format: 'date-time' })
  periodStart!: string;

  @ApiProperty({ format: 'date-time' })
  periodEnd!: string;

  @ApiProperty({ description: 'Every successful call of the month so far' })
  requests!: number;

  @ApiProperty({ description: 'The calls that count towards the tiers' })
  billableRequests!: number;

  @ApiProperty({ type: [InvoiceLineResponse] })
  items!: InvoiceLineResponse[];

  @ApiProperty({ example: 0.1 })
  vat!: number;

  @ApiProperty({ example: 96.8, description: 'VAT included' })
  amountUsd!: number;

  @ApiProperty({ example: 2463560 })
  amountVnd!: number;
}

/** An invoice of the organization; `amount` includes VAT. */
export class InvoiceResponse {
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) periodStart!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) periodEnd!: string | null;
  @ApiProperty({ type: Number, nullable: true }) amountVnd!: number | null;
  @ApiProperty({ type: InvoiceBreakdownResponse, nullable: true })
  breakdown!: InvoiceBreakdownResponse | null;
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'INV-2026-1234567890' })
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

  @ApiProperty({ type: String, nullable: true, description: 'Why it was cancelled' })
  cancelReason!: string | null;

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

export class BillingOptionsResponse {
  @ApiProperty({ description: 'Invoices can be paid by bank transfer' })
  enabled!: boolean;

  @ApiProperty({ description: 'Paying is only a simulation' })
  sandbox!: boolean;

  @ApiProperty({ description: 'The invoice of the last month can be issued by hand' })
  canIssue!: boolean;

  @ApiProperty({ description: 'Invoices are issued automatically after each month' })
  automatic!: boolean;
}

export class CouponCheckResponse {
  @ApiProperty({ example: 'WELCOME50' })
  code!: string;

  @ApiProperty({ enum: ['PERCENTAGE', 'FIXED_AMOUNT'] })
  discountType!: 'PERCENTAGE' | 'FIXED_AMOUNT';

  @ApiProperty({ example: 50 })
  discountValue!: number;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  expiresAt!: string | null;

  @ApiProperty({ example: 24.5 })
  discountedAmount!: number;

  @ApiProperty({ example: 24.5 })
  finalPrice!: number;
}

/** A coupon as the administrator sees it. */
export class CouponResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'WELCOME50' })
  code!: string;

  @ApiProperty({ enum: ['PERCENTAGE', 'FIXED_AMOUNT'] })
  discountType!: 'PERCENTAGE' | 'FIXED_AMOUNT';

  @ApiProperty({ example: 50 })
  discountValue!: number;

  @ApiProperty({ example: 100 })
  maxUses!: number;

  @ApiProperty({ example: 3 })
  timesUsed!: number;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  expiresAt!: string | null;

  @ApiProperty({ example: 'ACTIVE' })
  status!: string;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class PaymentInvoiceResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() invoiceNumber!: string;
  @ApiProperty({ enum: INVOICE_STATUSES }) status!: (typeof INVOICE_STATUSES)[number];
  @ApiProperty() amountVnd!: number;
}

/** A bank transfer as the administrator sees it. */
export class AdminPaymentResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() transactionReference!: string;
  @ApiProperty() amount!: number;
  @ApiProperty() currency!: string;
  @ApiProperty({ enum: PAYMENT_STATUSES }) status!: (typeof PAYMENT_STATUSES)[number];
  @ApiProperty({ type: String, nullable: true, description: 'What the customer typed' })
  memo!: string | null;
  @ApiProperty({ type: String, nullable: true }) bankName!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: String, nullable: true }) resolvedBy!: string | null;
  @ApiProperty({ type: () => CustomerOrganizationResponse, nullable: true })
  organization!: CustomerOrganizationResponse | null;
  @ApiProperty({ type: PaymentInvoiceResponse, nullable: true })
  invoice!: PaymentInvoiceResponse | null;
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
