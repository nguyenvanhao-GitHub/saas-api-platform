import { Schemas } from '../api';

export type Product = Schemas['ProductResponse'];
export type PlanType = Product['planType'];
export type Subscription = Schemas['SubscriptionResponse'];
/** Amount in USD, VAT included. */
export type Invoice = Schemas['InvoiceResponse'];
/** The same with the customer's organization, for administrators. */
export type AdminSubscription = Schemas['AdminSubscriptionResponse'];
export type AdminInvoice = Schemas['AdminInvoiceResponse'];
export type VietQrResponse = Schemas['VietQrResponse'];
export type UpsertProductDto = Schemas['UpsertProductDto'];
export type CreateCouponDto = Schemas['CreateCouponDto'];

export interface Coupon {
  id: string;
  code: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  maxUses: number;
  timesUsed: number;
  expiresAt: string | null;
  status: string;
  discountedAmount?: number;
  finalPrice?: number;
}
