import { billPeriod, HeldPlan, usageSpans } from './period-billing';

/** A month of exactly 30 days, so shares are easy to check by hand. */
const period = { start: new Date('2026-11-01T00:00:00Z'), end: new Date('2026-12-01T00:00:00Z') };
const day = (n: number) => new Date(Date.UTC(2026, 10, n));

function plan(id: string, planType: string, basePrice: string, from: Date, to?: Date): HeldPlan {
  return {
    id,
    planType,
    basePrice,
    couponCode: null,
    couponDiscountType: null,
    couponDiscountValue: null,
    createdAt: from,
    cancelledAt: to ?? null,
    product: { name: id },
  };
}

/** The bill when each usage span had the calls that `callsAt` returns for its start. */
function bill(plans: HeldPlan[], callsAt: (from: Date) => number) {
  const spans = usageSpans(plans, period);
  const calls = spans.map(({ from }) => callsAt(from));
  return { spans, ...billPeriod(plans, period, spans, calls, 25_000) };
}

describe('billing a month', () => {
  it('charges a plan held all month its full price, with usage and VAT', () => {
    const { items, amount, amountVnd } = bill(
      [plan('growth', 'TIERED', '49', day(-40))],
      () => 15_000,
    );
    // 49 + 9,000 x 0.005 + 5,000 x 0.003 = 109; + 10% VAT = 119.90
    expect(items).toEqual([
      expect.objectContaining({ share: 1, units: 15_000, subtotal: 109, discount: 0 }),
    ]);
    expect(amount.toFixed(2)).toBe('119.90');
    expect(amountVnd.toFixed(0)).toBe('2997500');
  });

  it('charges only the days a plan was held, whether it started late or ended early', () => {
    const late = bill([plan('p', 'FIXED', '30', day(16))], () => 0);
    expect(late.items[0]).toMatchObject({ share: 0.5, subtotal: 15 });
    const early = bill([plan('p', 'FIXED', '30', day(-5), day(4))], () => 0);
    expect(early.items[0]).toMatchObject({ share: 0.1, subtotal: 3, to: day(4).toISOString() });
  });

  it('counts the included calls and the tiers once when the plan changes in the month', () => {
    const plans = [
      plan('old', 'METERED', '0', day(-5), day(11)),
      plan('new', 'TIERED', '0', day(11)),
    ];
    const { spans, items } = bill(plans, (from) => (from < day(11) ? 900 : 9_200));
    expect(spans.map(({ planId }) => planId)).toEqual(['old', 'new']);
    // Calls 901 to 1,000 are still included, 9,000 cost 0.005 and the last 100 cost 0.003.
    expect(items.map(({ units, subtotal }) => ({ units, subtotal }))).toEqual([
      { units: 900, subtotal: 0 },
      { units: 9_200, subtotal: 45.3 },
    ]);
    expect(items[1].tiers.map(({ calls }) => calls)).toEqual([100, 9_000, 100]);
  });

  it('does not bill calls made under a fixed plan, or without a plan', () => {
    const plans = [
      plan('fixed', 'FIXED', '30', day(1), day(11)),
      plan('usage', 'METERED', '0', day(21)),
    ];
    const { spans, items } = bill(plans, () => 5_000);
    expect(spans.map(({ planId }) => planId)).toEqual([null, 'usage']);
    expect(items.map(({ units }) => units)).toEqual([0, 5_000]);
  });

  it('bills each call once when two usage plans overlap', () => {
    const plans = [plan('a', 'METERED', '0', day(-9), day(21)), plan('b', 'METERED', '0', day(-8))];
    const { spans } = bill(plans, () => 1);
    expect(spans).toEqual([
      { from: period.start, to: day(21), planId: 'a' },
      { from: day(21), to: period.end, planId: 'b' },
    ]);
  });

  it('gives a fixed discount for the same part of the month as the price', () => {
    const half = {
      ...plan('p', 'FIXED', '30', day(16)),
      couponCode: 'TEN',
      couponDiscountType: 'FIXED_AMOUNT',
      couponDiscountValue: '10',
    };
    expect(bill([half], () => 0).items[0]).toMatchObject({ subtotal: 15, discount: 5 });
    const percent = { ...half, couponDiscountType: 'PERCENTAGE' };
    expect(bill([percent], () => 0).items[0]).toMatchObject({ subtotal: 15, discount: 1.5 });
  });

  it('charges nothing without a plan', () => {
    const { spans, items, amount } = bill([], () => 8_000);
    expect(spans).toEqual([{ from: period.start, to: period.end, planId: null }]);
    expect(items).toEqual([]);
    expect(amount.toNumber()).toBe(0);
  });
});
