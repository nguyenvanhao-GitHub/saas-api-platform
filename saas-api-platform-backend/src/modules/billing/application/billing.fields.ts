import { Prisma } from '@prisma/client';

/** The only columns of plans, coupons and invoices that leave the server. */

const PERSON = { select: { id: true, email: true, fullName: true } } as const;
const CUSTOMER = { select: { id: true, name: true, slug: true } } as const;

export const PRODUCT_FIELDS = {
  id: true,
  code: true,
  name: true,
  description: true,
  basePrice: true,
  planType: true,
  rateLimitPerMinute: true,
  createdAt: true,
} satisfies Prisma.ApiProductSelect;

export const COUPON_FIELDS = {
  id: true,
  code: true,
  discountType: true,
  discountValue: true,
  maxUses: true,
  timesUsed: true,
  expiresAt: true,
  status: true,
  createdAt: true,
} satisfies Prisma.CouponSelect;

export const SUBSCRIPTION_FIELDS = {
  id: true,
  organizationId: true,
  userId: true,
  productId: true,
  status: true,
  cancelledAt: true,
  couponCode: true,
  couponDiscountType: true,
  couponDiscountValue: true,
  basePrice: true,
  planType: true,
  rateLimitPerMinute: true,
  createdAt: true,
  product: { select: PRODUCT_FIELDS },
  user: PERSON,
} satisfies Prisma.SubscriptionSelect;

export const INVOICE_FIELDS = {
  id: true,
  invoiceNumber: true,
  organizationId: true,
  userId: true,
  periodStart: true,
  periodEnd: true,
  amount: true,
  amountVnd: true,
  breakdown: true,
  s3PdfUrl: true,
  status: true,
  cancelReason: true,
  createdAt: true,
  user: PERSON,
} satisfies Prisma.InvoiceSelect;

/** The administrator's lists also name the customer. */
export const ADMIN_SUBSCRIPTION_FIELDS = { ...SUBSCRIPTION_FIELDS, organization: CUSTOMER };
export const ADMIN_INVOICE_FIELDS = { ...INVOICE_FIELDS, organization: CUSTOMER };
