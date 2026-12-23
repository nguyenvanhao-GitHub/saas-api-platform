import Decimal from 'decimal.js';
import { cents, PlanType, PricingRules, savedCoupon, TierLine } from './pricing.rules';

/** Prices on the public pricing page exclude VAT; invoices include it. */
export const VAT_RATE = 0.1;

export interface Period {
  start: Date;
  end: Date;
}

/** A purchase of a plan with the terms it was bought at. */
export interface HeldPlan {
  id: string;
  planType: string;
  basePrice: { toString(): string };
  couponCode: string | null;
  couponDiscountType: string | null;
  couponDiscountValue: { toString(): string } | null;
  createdAt: Date;
  cancelledAt: Date | null;
  product: { name: string };
}

/** Time during which one plan covers the calls. */
export interface UsageSpan {
  from: Date;
  to: Date;
  planId: string | null;
}

export interface PlanLine {
  subscriptionId: string;
  product: string;
  planType: PlanType;
  /** The part of the month the plan was held, and that part as a fraction. */
  from: string;
  to: string;
  share: number;
  units: number;
  basePrice: string;
  subtotal: number;
  couponCode: string | null;
  discount: number;
  tiers: TierLine[];
}

export interface PeriodBill {
  items: PlanLine[];
  amount: Decimal;
  amountVnd: Decimal;
}

const heldFrom = (plan: HeldPlan, { start }: Period) =>
  plan.createdAt > start ? plan.createdAt : start;
const heldTo = (plan: HeldPlan, { end }: Period) =>
  plan.cancelledAt && plan.cancelledAt < end ? plan.cancelledAt : end;

const oldestFirst = (a: HeldPlan, b: HeldPlan) =>
  a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1);

/**
 * Cuts the month wherever a metered or tiered plan starts or ends. The calls of each
 * part belong to the oldest such plan held at that time, so no call is billed twice;
 * calls made without one (fixed plan or no plan) cost nothing extra.
 */
export function usageSpans(plans: HeldPlan[], period: Period): UsageSpan[] {
  const metered = plans.filter((plan) => plan.planType !== 'FIXED').sort(oldestFirst);
  const cuts = [period.start, period.end];
  for (const plan of metered) cuts.push(heldFrom(plan, period), heldTo(plan, period));
  const times = [...new Set(cuts.map((cut) => cut.getTime()))].sort((a, b) => a - b);
  return times.slice(0, -1).map((time, index) => {
    const from = new Date(time);
    const owner = metered.find(
      (plan) => heldFrom(plan, period) <= from && heldTo(plan, period) > from,
    );
    return { from, to: new Date(times[index + 1]), planId: owner?.id ?? null };
  });
}

/**
 * The invoice of one month: every plan pays its base price for the time it was held,
 * and the included calls and tiers are counted once for the month, also when the
 * customer changed plans. `calls` has the delivered calls of each usage span.
 */
export function billPeriod(
  plans: HeldPlan[],
  period: Period,
  spans: UsageSpan[],
  calls: number[],
  rate: number,
): PeriodBill {
  const units = new Map<string, number>();
  spans.forEach(({ planId }, index) => {
    if (planId) units.set(planId, (units.get(planId) ?? 0) + calls[index]);
  });

  let counted = 0;
  const items = [...plans].sort(oldestFirst).map((plan): PlanLine => {
    const planType = plan.planType as PlanType;
    const [from, to] = [heldFrom(plan, period), heldTo(plan, period)];
    const share = new Decimal(Math.max(0, to.getTime() - from.getTime())).div(
      period.end.getTime() - period.start.getTime(),
    );
    const requestsUsed = units.get(plan.id) ?? 0;
    const coupon = savedCoupon(plan);
    if (coupon.couponDiscountType === 'FIXED_AMOUNT') {
      coupon.couponDiscountValue = share.times(coupon.couponDiscountValue ?? 0).toNumber();
    }
    const cost = PricingRules.calculate({
      planType,
      basePriceUsd: cents(share.times(plan.basePrice.toString())),
      requestsUsed,
      requestsBefore: counted,
      vatRate: 0,
      ...coupon,
    });
    counted += requestsUsed;
    return {
      subscriptionId: plan.id,
      product: plan.product.name,
      planType,
      from: from.toISOString(),
      to: to.toISOString(),
      share: share.toDecimalPlaces(4).toNumber(),
      units: requestsUsed,
      basePrice: new Decimal(plan.basePrice.toString()).toFixed(2),
      subtotal: cost.subtotalUsd,
      couponCode: plan.couponCode,
      discount: cost.discountUsd,
      tiers: cost.tierBreakdown,
    };
  });

  const amount = items
    .reduce((sum, item) => sum.plus(item.subtotal).minus(item.discount), new Decimal(0))
    .times(new Decimal(1).plus(VAT_RATE))
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const amountVnd = amount.times(rate).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  return { items, amount, amountVnd };
}
