import { z } from 'zod';
import type vi from '@/i18n/dictionaries/vi.json';
import type { Locale } from '@/i18n/locales';
import type { components } from '@/lib/api/schema';

type Quote = components['schemas']['QuoteResponse'];
export type ValidationMessages = (typeof vi)['validation'];

export const PLAN_TYPES = ['FIXED', 'METERED', 'TIERED'] as const;

/**
 * Reads a number as people type it, with thousands separated by `group` or not
 * at all. NaN for anything else, also for an empty field.
 */
function readNumber(typed: string, group: '.' | ','): number {
  const text = typed.replace(/\s/g, '');
  const mark = group === '.' ? ',' : '.';
  const grouped = new RegExp(`^-?\\d{1,3}(\\${group}\\d{3})+(\\${mark}\\d+)?$`).test(text);
  const digits = grouped ? text.replaceAll(group, '') : text;
  return /^-?\d+([.,]\d+)?$/.test(digits) ? Number(digits.replace(',', '.')) : NaN;
}

/**
 * Same rules as CalculateQuoteDto on the API, checked before the request is
 * sent, with messages in the visitor's language. Numbers are read the way that
 * language writes them: 1.000,5 in Vietnamese is 1,000.5 in the others.
 */
export function quoteFormSchema(m: ValidationMessages, lang: Locale) {
  return z.object({
    planType: z.enum(PLAN_TYPES, { error: m.planType }),
    basePriceUsd: z
      .string({ error: m.priceNumber })
      .transform((text) => readNumber(text, lang === 'vi' ? '.' : ','))
      .pipe(z.number({ error: m.priceNumber }).min(0, m.priceMin).max(100_000, m.priceMax)),
    requestsUsed: z
      .string({ error: m.requestsNumber })
      // A whole number, so 15.000 and 15,000 can only mean fifteen thousand.
      .transform((text) => readNumber(text, text.includes(',') ? ',' : '.'))
      .pipe(
        z
          .number({ error: m.requestsNumber })
          .int(m.requestsInt)
          .min(0, m.requestsMin)
          .max(1_000_000_000, m.requestsMax),
      ),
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

/** The form as the visitor filled it in, so an answer never empties the fields. */
export function formValues(form: FormData): QuoteFormValues {
  const text = (name: keyof QuoteFormValues) => {
    const value = form.get(name);
    return typeof value === 'string' ? value : '';
  };
  return {
    planType: text('planType'),
    basePriceUsd: text('basePriceUsd'),
    requestsUsed: text('requestsUsed'),
    couponCode: text('couponCode'),
  };
}

export type QuoteFormState =
  | { status: 'idle'; values: QuoteFormValues }
  | { status: 'invalid'; values: QuoteFormValues; fieldErrors: Record<string, string> }
  | { status: 'error'; values: QuoteFormValues; message: string }
  | { status: 'success'; values: QuoteFormValues; quote: Quote };

export const initialQuoteState: QuoteFormState = {
  status: 'idle',
  values: { planType: 'TIERED', basePriceUsd: '49', requestsUsed: '15000', couponCode: '' },
};
