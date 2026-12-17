'use server';

import { headers } from 'next/headers';
import { getDictionary } from '@/i18n/get-dictionary';
import { DEFAULT_LOCALE, hasLocale } from '@/i18n/locales';
import { api, problemMessage } from '@/lib/api/client';
import { quoteFormSchema, type QuoteFormState } from './quote-form';

/**
 * Server Action behind the price estimator. Runs on the portal's server, so
 * the browser never calls the API cross-origin. The quote endpoint is public,
 * so there is no session to check; input is validated here before it leaves.
 * The form carries the page language, used for messages and Accept-Language.
 */
export async function estimateQuote(
  _previous: QuoteFormState,
  formData: FormData,
): Promise<QuoteFormState> {
  const requested = formData.get('lang');
  const lang = typeof requested === 'string' && hasLocale(requested) ? requested : DEFAULT_LOCALE;
  const t = await getDictionary(lang);

  const raw = {
    planType: formData.get('planType'),
    basePriceUsd: formData.get('basePriceUsd'),
    requestsUsed: formData.get('requestsUsed'),
    couponCode: formData.get('couponCode'),
  };
  const values = Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [key, typeof value === 'string' ? value : '']),
  ) as QuoteFormState['values'];

  const parsed = quoteFormSchema(t.validation).safeParse(raw);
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
      headers: { ...(await forwardedFor()), 'Accept-Language': lang },
    });
    if (!data) {
      return { status: 'error', values, message: problemMessage(error, t.estimator.failed) };
    }
    return { status: 'success', values, quote: data.data };
  } catch {
    return { status: 'error', values, message: t.errors.unreachable };
  }
}

/** Passes on the client address set by the reverse proxy in front of the portal. */
async function forwardedFor(): Promise<Record<string, string>> {
  const incoming = await headers();
  const chain = incoming.get('x-forwarded-for');
  const client = chain?.split(',').at(-1)?.trim() ?? incoming.get('x-real-ip');
  return client ? { 'X-Forwarded-For': client } : {};
}
