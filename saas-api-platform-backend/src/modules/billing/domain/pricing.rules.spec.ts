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
