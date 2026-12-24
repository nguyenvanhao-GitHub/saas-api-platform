import { PricingRules } from './pricing.rules';

describe('PricingRules (Domain Strategy)', () => {
  it('calculates TIERED volume discounts with percentage coupon and 10% VAT', () => {
    const quote = PricingRules.calculate({
      planType: 'TIERED',
      basePriceUsd: 50,
      requestsUsed: 15000, // 1000 free, 9000 * 0.005 = 45, 5000 * 0.003 = 15 => overage 60
      couponDiscountType: 'PERCENTAGE',
      couponDiscountValue: 10, // 10% off 110 = 11 => taxable 99 => VAT 9.9 => total 108.9
      vatRate: 0.1,
      vndExchangeRate: 25000,
    });

    expect(quote.overageAmountUsd).toBe(60);
    expect(quote.subtotalUsd).toBe(110);
    expect(quote.discountUsd).toBe(11);
    expect(quote.vatUsd).toBe(9.9);
    expect(quote.totalUsd).toBe(108.9);
    expect(quote.totalVnd).toBe(2722500);
    expect(quote.tierBreakdown).toHaveLength(3);
  });

  it.each([
    [999, 0, 0],
    [1000, 0, 0],
    [1001, 0.01, 0.01],
    [1003, 0.02, 0.02],
    [9999, 45, 45],
    [10000, 45, 45],
    [10001, 45.01, 45],
    [10002, 45.01, 45.01],
  ])('rounds metered and tiered charges for %i calls', (requestsUsed, metered, tiered) => {
    const input = { requestsUsed, basePriceUsd: 0 };
    expect(PricingRules.calculate({ ...input, planType: 'METERED' }).overageAmountUsd).toBe(
      metered,
    );
    const quote = PricingRules.calculate({ ...input, planType: 'TIERED' });
    expect(quote.overageAmountUsd).toBe(tiered);
    expect(quote.tierBreakdown.reduce((sum, line) => sum + line.calls, 0)).toBe(requestsUsed);
  });

  it('rounds half a dong up after USD cents', () => {
    expect(
      PricingRules.calculate({
        planType: 'FIXED',
        requestsUsed: 0,
        basePriceUsd: 19.99,
        vatRate: 0,
        vndExchangeRate: 25450,
      }).totalVnd,
    ).toBe(508746);
  });

  it('rounds the discount before VAT and caps it at the gross amount', () => {
    const input = {
      planType: 'FIXED' as const,
      requestsUsed: 0,
      basePriceUsd: 1.05,
      couponDiscountType: 'PERCENTAGE' as const,
    };
    expect(PricingRules.calculate({ ...input, couponDiscountValue: 10 })).toMatchObject({
      discountUsd: 0.11,
      vatUsd: 0.09,
      totalUsd: 1.03,
    });
    expect(PricingRules.calculate({ ...input, couponDiscountValue: 120 })).toMatchObject({
      discountUsd: 1.05,
      vatUsd: 0,
      totalUsd: 0,
    });
  });

  it('keeps overage at 0 for FIXED plan', () => {
    const quote = PricingRules.calculate({
      planType: 'FIXED',
      basePriceUsd: 49,
      requestsUsed: 50000,
      vatRate: 0.1,
    });
    expect(quote.overageAmountUsd).toBe(0);
    expect(quote.totalUsd).toBe(53.9);
  });
});
