import { Schemas } from '../api';

export type Product = Schemas['ProductResponse'];
export type PlanType = Product['planType'];
export type Subscription = Schemas['SubscriptionResponse'];
/** Amount in USD, VAT included. */
export type Invoice = Schemas['InvoiceResponse'];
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
  expiresAt: string;
  status: string;
  discountedAmount?: number;
  finalPrice?: number;
}
