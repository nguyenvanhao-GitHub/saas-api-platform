import { z } from 'zod';
import type { components } from '@/lib/api/schema';

type Quote = components['schemas']['QuoteResponse'];

export const PLAN_TYPES = ['FIXED', 'METERED', 'TIERED'] as const;

/** Same rules as CalculateQuoteDto on the API, checked before the request is sent. */
export const quoteFormSchema = z.object({
  planType: z.enum(PLAN_TYPES, { error: 'Chọn một loại gói' }),
  basePriceUsd: z.coerce
    .number({ error: 'Nhập giá gói bằng số' })
    .min(0, 'Giá gói không được âm')
    .max(100_000, 'Giá gói tối đa 100.000 USD'),
  requestsUsed: z.coerce
    .number({ error: 'Nhập số request bằng số' })
    .int('Số request phải là số nguyên')
    .min(0, 'Số request không được âm')
    .max(1_000_000_000, 'Tối đa 1 tỷ request mỗi tháng'),
  couponCode: z
    .string()
    .trim()
    .max(32, 'Mã giảm giá tối đa 32 ký tự')
    .regex(/^[A-Za-z0-9_-]*$/, 'Mã giảm giá chỉ gồm chữ, số, - và _')
    .transform((value) => (value === '' ? undefined : value))
    .optional(),
});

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
