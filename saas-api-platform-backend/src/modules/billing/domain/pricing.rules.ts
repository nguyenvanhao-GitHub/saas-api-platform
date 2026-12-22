import Decimal from 'decimal.js';

// Round each tier, discount and tax to cents, then convert the final amount to VND.
const cents = (value: Decimal) => value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();

export type PlanType = 'FIXED' | 'METERED' | 'TIERED';

/** Requests included each month in metered and tiered plans before overage starts. */
export const INCLUDED_MONTHLY_REQUESTS = 1000;

/** First instant of the current calendar month, UTC: the billing period start. */
export function billingPeriodStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/**
 * How long a call may stay unconfirmed. After this the usage reconciler settles
 * it, and only then is a month that has just ended ready to invoice.
 */
export const USAGE_SETTLE_MS = 15 * 60_000;

/** The latest calendar month (UTC) that has ended and is ready to invoice: [start, end). */
export function closedBillingPeriod(now = new Date()): { start: Date; end: Date } {
  const end = billingPeriodStart(new Date(now.getTime() - USAGE_SETTLE_MS));
  const start = billingPeriodStart(new Date(end.getTime() - 1));
  return { start, end };
}

export interface BillingQuoteInput {
  planType: PlanType;
  basePriceUsd: number;
  requestsUsed: number;
  couponDiscountType?: 'PERCENTAGE' | 'FIXED_AMOUNT';
  couponDiscountValue?: number;
  vatRate?: number;
  vndExchangeRate?: number;
}

/** Coupon terms saved on a subscription, in the form `PricingRules.calculate` takes. */
export function savedCoupon(subscription: {
  couponDiscountType?: string | null;
  couponDiscountValue?: { toString(): string } | null;
}): Pick<BillingQuoteInput, 'couponDiscountType' | 'couponDiscountValue'> {
  if (!subscription.couponDiscountType || subscription.couponDiscountValue == null) return {};
  return {
    couponDiscountType: subscription.couponDiscountType as 'PERCENTAGE' | 'FIXED_AMOUNT',
    couponDiscountValue: Number(subscription.couponDiscountValue),
  };
}

export interface BillingQuoteResult {
  planType: PlanType;
  baseAmountUsd: number;
  overageAmountUsd: number;
  subtotalUsd: number;
  discountUsd: number;
  vatUsd: number;
  totalUsd: number;
  totalVnd: number;
  tierBreakdown: Array<{ tier: string; calls: number; unitPriceUsd: number; amountUsd: number }>;
}

export class PricingRules {
  static calculate(input: BillingQuoteInput): BillingQuoteResult {
    const base = cents(new Decimal(Math.max(0, Number(input.basePriceUsd) || 0)));
    const calls = Math.max(0, Math.floor(Number(input.requestsUsed) || 0));
    const vatRate = input.vatRate ?? 0.1;
    const fx = input.vndExchangeRate ?? 25450;

    let overage = 0;
    const tierBreakdown: BillingQuoteResult['tierBreakdown'] = [];

    if (input.planType === 'METERED') {
      const billable = Math.max(0, calls - INCLUDED_MONTHLY_REQUESTS);
      overage = cents(new Decimal(billable).times('0.005'));
      tierBreakdown.push(
        {
          tier: 'Included Free Quota (0 - 1,000)',
          calls: Math.min(calls, INCLUDED_MONTHLY_REQUESTS),
          unitPriceUsd: 0,
          amountUsd: 0,
        },
        {
          tier: 'Standard Metered (> 1,000)',
          calls: billable,
          unitPriceUsd: 0.005,
          amountUsd: overage,
        },
      );
    } else if (input.planType === 'TIERED') {
      const t1 = Math.min(calls, INCLUDED_MONTHLY_REQUESTS);
      const t2 = Math.min(Math.max(0, calls - INCLUDED_MONTHLY_REQUESTS), 9000);
      const t3 = Math.max(0, calls - 10000);
      const amt2 = cents(new Decimal(t2).times('0.005'));
      const amt3 = cents(new Decimal(t3).times('0.003'));
      overage = cents(new Decimal(amt2).plus(amt3));
      tierBreakdown.push(
        { tier: 'Tier 1 (0 - 1,000)', calls: t1, unitPriceUsd: 0, amountUsd: 0 },
        { tier: 'Tier 2 (1,001 - 10,000)', calls: t2, unitPriceUsd: 0.005, amountUsd: amt2 },
        { tier: 'Tier 3 (10,001+)', calls: t3, unitPriceUsd: 0.003, amountUsd: amt3 },
      );
    } else {
      tierBreakdown.push({
        tier: 'Fixed Subscription Allowance',
        calls,
        unitPriceUsd: 0,
        amountUsd: 0,
      });
    }

    const subtotalUsd = cents(new Decimal(base).plus(overage));
    const coupon = Math.max(0, input.couponDiscountValue ?? 0);
    let discountUsd = 0;
    if (input.couponDiscountType === 'PERCENTAGE') {
      discountUsd = cents(new Decimal(subtotalUsd).times(Math.min(100, coupon)).div(100));
    } else if (input.couponDiscountType === 'FIXED_AMOUNT') {
      discountUsd = cents(Decimal.min(subtotalUsd, coupon));
    }
    const taxable = new Decimal(subtotalUsd).minus(discountUsd);
    const vatUsd = cents(taxable.times(vatRate));
    const total = taxable.plus(vatUsd);
    const totalUsd = total.toNumber();
    const totalVnd = total.times(fx).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

    return {
      planType: input.planType,
      baseAmountUsd: base,
      overageAmountUsd: overage,
      subtotalUsd,
      discountUsd,
      vatUsd,
      totalUsd,
      totalVnd,
      tierBreakdown,
    };
  }
}
