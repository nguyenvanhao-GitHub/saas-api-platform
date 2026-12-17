import { z } from 'zod';
import type vi from '@/i18n/dictionaries/vi.json';
import type { components } from '@/lib/api/schema';

type Quote = components['schemas']['QuoteResponse'];
export type ValidationMessages = (typeof vi)['validation'];

export const PLAN_TYPES = ['FIXED', 'METERED', 'TIERED'] as const;

/**
 * Same rules as CalculateQuoteDto on the API, checked before the request is
 * sent, with messages in the visitor's language.
 */
export function quoteFormSchema(m: ValidationMessages) {
  return z.object({
    planType: z.enum(PLAN_TYPES, { error: m.planType }),
    basePriceUsd: z.coerce
      .number({ error: m.priceNumber })
      .min(0, m.priceMin)
      .max(100_000, m.priceMax),
    requestsUsed: z.coerce
      .number({ error: m.requestsNumber })
      .int(m.requestsInt)
      .min(0, m.requestsMin)
      .max(1_000_000_000, m.requestsMax),
    couponCode: z
      .string()
      .trim()
      .max(32, m.couponMax)
      .regex(/^[A-Za-z0-9_-]*$/, m.couponChars)
      .transform((value) => (value === '' ? undefined : value))
      .optional(),
  });
}

export type QuoteFormValues = {
  planType: string;
  basePriceUsd: string;
  requestsUsed: string;
  couponCode: string;
};

export type QuoteFormState =
  | { status: 'idle'; values: QuoteFormValues }
  | { status: 'invalid'; values: QuoteFormValues; fieldErrors: Record<string, string> }
  | { status: 'error'; values: QuoteFormValues; message: string }
  | { status: 'success'; values: QuoteFormValues; quote: Quote };

export const initialQuoteState: QuoteFormState = {
  status: 'idle',
  values: { planType: 'TIERED', basePriceUsd: '49', requestsUsed: '15000', couponCode: '' },
};
