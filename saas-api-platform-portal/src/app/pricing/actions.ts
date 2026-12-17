'use server';

import { headers } from 'next/headers';
import { api, problemMessage } from '@/lib/api/client';
import { quoteFormSchema, type QuoteFormState } from './quote-form';

/**
 * Server Action behind the price estimator. Runs on the portal's server, so
 * the browser never calls the API cross-origin. The quote endpoint is public,
 * so there is no session to check; input is validated here before it leaves.
 */
export async function estimateQuote(
  _previous: QuoteFormState,
  formData: FormData,
): Promise<QuoteFormState> {
  const raw = {
    planType: formData.get('planType'),
    basePriceUsd: formData.get('basePriceUsd'),
    requestsUsed: formData.get('requestsUsed'),
    couponCode: formData.get('couponCode'),
  };
  const values = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, typeof value === 'string' ? value : '']),
  ) as QuoteFormState['values'];

  const parsed = quoteFormSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0]);
      fieldErrors[field] ??= issue.message;
    }
    return { status: 'invalid', values, fieldErrors };
  }

  try {
    const { data, error } = await api.POST('/api/v1/billing/quote', {
      body: parsed.data,
      // Rate limits apply per client, not to the portal server as a whole.
      headers: await forwardedFor(),
    });
    if (!data) {
      return {
        status: 'error',
        values,
        message: problemMessage(error, 'Không tính được báo giá, vui lòng thử lại.'),
      };
    }
    return { status: 'success', values, quote: data.data };
  } catch {
    return {
      status: 'error',
      values,
      message: 'Không kết nối được tới API. Vui lòng thử lại sau ít phút.',
    };
  }
}

/** Passes on the client address set by the reverse proxy in front of the portal. */
async function forwardedFor(): Promise<Record<string, string>> {
  const incoming = await headers();
  const chain = incoming.get('x-forwarded-for');
  const client = chain?.split(',').at(-1)?.trim() ?? incoming.get('x-real-ip');
  return client ? { 'X-Forwarded-For': client } : {};
}
