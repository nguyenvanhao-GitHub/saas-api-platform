import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import type { Locale } from '@/i18n/locales';
import { api, type DataError, type Product, type PublicStatus, type Result } from './client';

/**
 * Plans change rarely: cached for an hour and served from the prerendered page.
 * A failed fetch gets the shortest lifetime, which keeps it out of the
 * prerender, so a build without the API never freezes an error into the page.
 * Errors are codes; each page shows them in its own language. The list is
 * asked for, and cached, per language so the API can answer in it.
 */
export async function getProducts(lang: Locale): Promise<Result<Product[]>> {
  'use cache';
  cacheTag('products');
  try {
    const { data, error } = await api.GET('/api/v1/products', {
      headers: { 'Accept-Language': lang },
    });
    if (data) {
      cacheLife('hours');
      return { ok: true, data: data.data };
    }
    cacheLife('seconds');
    return { ok: false, error: error ? 'failed' : 'unreachable' };
  } catch {
    cacheLife('seconds');
    return { ok: false, error: 'unreachable' };
  }
}

/** The status page is regenerated at most every 60 seconds (ISR). */
export const STATUS_REVALIDATE_SECONDS = 60;

/** A failed check is a finding too: the page says when it was made. */
export type StatusResult =
  { ok: true; data: PublicStatus } | { ok: false; error: DataError; checkedAt: string };

export async function getPublicStatus(): Promise<StatusResult> {
  'use cache';
  cacheTag('status');
  try {
    const { data } = await api.GET('/api/v1/public/status');
    if (data) {
      cacheLife({ stale: 30, revalidate: STATUS_REVALIDATE_SECONDS, expire: 300 });
      return { ok: true, data: data.data };
    }
    cacheLife('seconds');
    return { ok: false, error: 'failed', checkedAt: new Date().toISOString() };
  } catch {
    cacheLife('seconds');
    return { ok: false, error: 'unreachable', checkedAt: new Date().toISOString() };
  }
}
