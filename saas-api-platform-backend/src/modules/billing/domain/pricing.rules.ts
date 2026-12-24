import Decimal from 'decimal.js';

// Round each tier, discount and tax to cents, then convert the final amount to VND.
export const cents = (value: Decimal) => value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber();

export type PlanType = 'FIXED' | 'METERED' | 'TIERED';

/** Requests included each month in metered and tiered plans before overage starts. */
export const INCLUDED_MONTHLY_REQUESTS = 1000;

export interface UsageTier {
  /** Stable name for translations; `label` is the English text printed on invoices. */
  code: string;
  label: string;
  /** Last call of the month in this tier; null for the open-ended one. */
  upTo: number | null;
  unitPriceUsd: number;
}

/** Price of each call by its position in the month. Fixed plans include every call. */
export const USAGE_TIERS: Record<PlanType, readonly UsageTier[]> = {
  FIXED: [{ code: 'FIXED', label: 'Fixed Subscription Allowance', upTo: null, unitPriceUsd: 0 }],
  METERED: [
    {
      code: 'METERED_INCLUDED',
      label: 'Included Free Quota (0 - 1,000)',
      upTo: INCLUDED_MONTHLY_REQUESTS,
      unitPriceUsd: 0,
    },
    {
      code: 'METERED_OVERAGE',
      label: 'Standard Metered (> 1,000)',
      upTo: null,
      unitPriceUsd: 0.005,
    },
  ],
  TIERED: [
    {
      code: 'TIERED_1',
      label: 'Tier 1 (0 - 1,000)',
      upTo: INCLUDED_MONTHLY_REQUESTS,
      unitPriceUsd: 0,
    },
    { code: 'TIERED_2', label: 'Tier 2 (1,001 - 10,000)', upTo: 10_000, unitPriceUsd: 0.005 },
    { code: 'TIERED_3', label: 'Tier 3 (10,001+)', upTo: null, unitPriceUsd: 0.003 },
  ],
};

/** First instant of the current calendar month, UTC: the billing period start. */
export function billingPeriodStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** The calendar month (UTC) that contains `now`: [start, end). */
export function currentBillingPeriod(now = new Date()): { start: Date; end: Date } {
  const start = billingPeriodStart(now);
  return { start, end: new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)) };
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
  /** Calls already counted this month, when an earlier plan used part of the tiers. */
  requestsBefore?: number;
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

export interface TierLine {
  code: string;
  tier: string;
  calls: number;
  unitPriceUsd: number;
  amountUsd: number;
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
  tierBreakdown: TierLine[];
}

/** Splits calls number `before + 1` to `before + calls` of the month over the plan's tiers. */
function tierLines(planType: PlanType, calls: number, before: number): TierLine[] {
  let from = 0;
  return USAGE_TIERS[planType].map(({ code, label, upTo, unitPriceUsd }) => {
    const to = upTo ?? Infinity;
    const inTier = Math.max(0, Math.min(before + calls, to) - Math.max(before, from));
    from = to;
    return {
      code,
      tier: label,
      calls: inTier,
      unitPriceUsd,
      amountUsd: cents(new Decimal(inTier).times(unitPriceUsd)),
    };
  });
}

export class PricingRules {
  static calculate(input: BillingQuoteInput): BillingQuoteResult {
    const base = cents(new Decimal(Math.max(0, Number(input.basePriceUsd) || 0)));
    const calls = Math.max(0, Math.floor(Number(input.requestsUsed) || 0));
    const vatRate = input.vatRate ?? 0.1;
    const fx = input.vndExchangeRate ?? 25450;

    const tierBreakdown = tierLines(input.planType, calls, input.requestsBefore ?? 0);
    const overage = tierBreakdown
      .reduce((sum, line) => sum.plus(line.amountUsd), new Decimal(0))
      .toNumber();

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
