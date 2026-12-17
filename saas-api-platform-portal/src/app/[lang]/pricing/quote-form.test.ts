import { describe, expect, it } from 'vitest';
import en from '@/i18n/dictionaries/en.json';
import vi from '@/i18n/dictionaries/vi.json';
import { quoteFormSchema as schemaFor } from './quote-form';

const quoteFormSchema = schemaFor(vi.validation);

describe('quoteFormSchema', () => {
  it('turns form strings into the API request body', () => {
    const parsed = quoteFormSchema.parse({
      planType: 'TIERED',
      basePriceUsd: '49',
      requestsUsed: '15000',
      couponCode: ' welcome50 ',
    });
    expect(parsed).toEqual({
      planType: 'TIERED',
      basePriceUsd: 49,
      requestsUsed: 15000,
      couponCode: 'welcome50',
    });
  });

  it('drops an empty coupon instead of sending ""', () => {
    const parsed = quoteFormSchema.parse({
      planType: 'FIXED',
      basePriceUsd: '0',
      requestsUsed: '0',
      couponCode: '',
    });
    expect(parsed.couponCode).toBeUndefined();
  });

  it('rejects what the API would reject, with a message per field', () => {
    const result = quoteFormSchema.safeParse({
      planType: 'FREE',
      basePriceUsd: '-1',
      requestsUsed: '1.5',
      couponCode: 'bad code!',
    });
    expect(result.success).toBe(false);
    const fields = result.error?.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(
      expect.arrayContaining(['planType', 'basePriceUsd', 'requestsUsed', 'couponCode']),
    );
  });

  it('words its messages in the language it is given', () => {
    const result = schemaFor(en.validation).safeParse({
      planType: 'FIXED',
      basePriceUsd: '-1',
      requestsUsed: '0',
      couponCode: '',
    });
    expect(result.error?.issues[0].message).toBe(en.validation.priceMin);
  });
});
