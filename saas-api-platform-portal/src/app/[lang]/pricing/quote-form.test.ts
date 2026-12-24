import { describe, expect, it } from 'vitest';
import en from '@/i18n/dictionaries/en.json';
import vi from '@/i18n/dictionaries/vi.json';
import { quoteFormSchema as schemaFor } from './quote-form';

const quoteFormSchema = schemaFor(vi.validation, 'vi');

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
    const result = schemaFor(en.validation, 'en').safeParse({
      planType: 'FIXED',
      basePriceUsd: '-1',
      requestsUsed: '0',
      couponCode: '',
    });
    expect(result.error?.issues[0].message).toBe(en.validation.priceMin);
  });

  it.each([
    { lang: 'vi', price: '49,5', requests: '15.000', expected: [49.5, 15_000] },
    { lang: 'vi', price: '1.234,5', requests: '1.000.000', expected: [1234.5, 1_000_000] },
    { lang: 'en', price: '49.5', requests: '15,000', expected: [49.5, 15_000] },
    { lang: 'en', price: '1,234.5', requests: ' 15 000 ', expected: [1234.5, 15_000] },
    // Thousands written the other way still mean thousands: requests are whole numbers.
    { lang: 'vi', price: '49.5', requests: '15,000', expected: [49.5, 15_000] },
  ] as const)('reads $price and $requests as $lang writes them', (row) => {
    const parsed = schemaFor(vi.validation, row.lang).parse({
      planType: 'TIERED',
      basePriceUsd: row.price,
      requestsUsed: row.requests,
      couponCode: '',
    });
    expect([parsed.basePriceUsd, parsed.requestsUsed]).toEqual(row.expected);
  });

  it.each(['', '  ', 'abc', '1.2.3', '1e5'])('refuses "%s" instead of guessing', (text) => {
    const result = quoteFormSchema.safeParse({
      planType: 'TIERED',
      basePriceUsd: text,
      requestsUsed: text,
      couponCode: '',
    });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      vi.validation.priceNumber,
      vi.validation.requestsNumber,
    ]);
  });
});
