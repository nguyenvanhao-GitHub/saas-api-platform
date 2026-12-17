export type PlanType = 'FIXED' | 'METERED' | 'TIERED';

/** Requests included each month in metered and tiered plans before overage starts. */
export const INCLUDED_MONTHLY_REQUESTS = 1000;

/** First instant of the current calendar month, UTC: the billing period start. */
export function billingPeriodStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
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
    const base = Math.max(0, Number(input.basePriceUsd) || 0);
    const calls = Math.max(0, Math.floor(Number(input.requestsUsed) || 0));
    const vatRate = input.vatRate ?? 0.1;
    const fx = input.vndExchangeRate ?? 25450;

    let overage = 0;
    const tierBreakdown: BillingQuoteResult['tierBreakdown'] = [];

    if (input.planType === 'METERED') {
      const billable = Math.max(0, calls - INCLUDED_MONTHLY_REQUESTS);
      overage = Number((billable * 0.005).toFixed(2));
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
      const amt2 = Number((t2 * 0.005).toFixed(2));
      const amt3 = Number((t3 * 0.003).toFixed(2));
      overage = Number((amt2 + amt3).toFixed(2));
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

    const subtotalUsd = Number((base + overage).toFixed(2));

    let discountUsd = 0;
    if (input.couponDiscountType === 'PERCENTAGE' && input.couponDiscountValue) {
      discountUsd = Number(
        ((subtotalUsd * Math.min(100, Math.max(0, input.couponDiscountValue))) / 100).toFixed(2),
      );
    } else if (input.couponDiscountType === 'FIXED_AMOUNT' && input.couponDiscountValue) {
      discountUsd = Math.min(subtotalUsd, Math.max(0, input.couponDiscountValue));
    }

    const taxable = Math.max(0, Number((subtotalUsd - discountUsd).toFixed(2)));
    const vatUsd = Number((taxable * vatRate).toFixed(2));
    const totalUsd = Number((taxable + vatUsd).toFixed(2));
    const totalVnd = Math.round(totalUsd * fx);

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
