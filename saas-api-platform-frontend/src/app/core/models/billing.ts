import { Schemas } from '../api';

export type Product = Schemas['ProductResponse'];
/** What one call costs up to `upTo` calls a month; null is "everything above". */
export type UsageTier = Schemas['UsageTierResponse'];
export type PlanType = Product['planType'];
export type Subscription = Schemas['SubscriptionResponse'];
/** Amount in USD, VAT included. */
export type Invoice = Schemas['InvoiceResponse'];
export type InvoiceLine = Schemas['InvoiceLineResponse'];
/** What the current month costs so far. */
export type InvoiceEstimate = Schemas['InvoiceEstimateResponse'];
export type DailyUsage = Schemas['DailyUsageResponse'];
export type Quote = Schemas['QuoteResponse'];
export type QuoteRequest = Schemas['CalculateQuoteDto'];
/** The same with the customer's organization, for administrators. */
export type AdminSubscription = Schemas['AdminSubscriptionResponse'];
export type AdminInvoice = Schemas['AdminInvoiceResponse'];
/** What this installation can do: take payments, issue invoices by hand or by itself. */
export type BillingOptions = Schemas['BillingOptionsResponse'];
export type AdminPayment = Schemas['AdminPaymentResponse'];
export type ResolvePaymentDto = Schemas['ResolvePaymentDto'];
export type VietQrResponse = Schemas['VietQrResponse'];
export type UpsertProductDto = Schemas['UpsertProductDto'];
export type Coupon = Schemas['CouponResponse'];
/** A code that can be used now, and what it does to a price. */
export type CouponCheck = Schemas['CouponCheckResponse'];
export type CreateCouponDto = Schemas['CreateCouponDto'];
