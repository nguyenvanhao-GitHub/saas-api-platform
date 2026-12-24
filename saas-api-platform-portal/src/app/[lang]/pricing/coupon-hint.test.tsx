import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import en from '@/i18n/dictionaries/en.json';
import { CouponHint } from './coupon-hint';

describe('CouponHint', () => {
  it('offers the coupon of this site', () => {
    const { container } = render(<CouponHint code="SPRING20" text={en.pricing.couponHint} />);
    expect(container.textContent).toBe('Try the code SPRING20 to see a discount applied.');
  });

  it('says nothing when no coupon is set', () => {
    const { container } = render(<CouponHint code="" text={en.pricing.couponHint} />);
    expect(container.innerHTML).toBe('');
  });
});
