import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { api, type Product, type PublicStatus, type Result } from './client';

const UNREACHABLE = 'Không kết nối được tới API. Vui lòng thử lại sau ít phút.';

/**
 * Plans change rarely: cached for an hour and served from the prerendered page.
 * A failed fetch gets the shortest lifetime, which keeps it out of the
 * prerender, so a build without the API never freezes an error into the page.
 */
export async function getProducts(): Promise<Result<Product[]>> {
  'use cache';
  cacheTag('products');
  try {
    const { data, error } = await api.GET('/api/v1/products');
    if (data) {
      cacheLife('hours');
      return { ok: true, data: data.data };
    }
    cacheLife('seconds');
    return { ok: false, error: error ? 'API trả về lỗi khi lấy danh sách gói.' : UNREACHABLE };
  } catch {
    cacheLife('seconds');
    return { ok: false, error: UNREACHABLE };
  }
}

/** The status page is regenerated at most every 60 seconds (ISR). */
export const STATUS_REVALIDATE_SECONDS = 60;

export async function getPublicStatus(): Promise<Result<PublicStatus>> {
  'use cache';
  cacheTag('status');
  try {
    const { data } = await api.GET('/api/v1/public/status');
    if (data) {
      cacheLife({ stale: 30, revalidate: STATUS_REVALIDATE_SECONDS, expire: 300 });
      return { ok: true, data: data.data };
    }
    cacheLife('seconds');
    return { ok: false, error: 'API trả về lỗi khi lấy trạng thái hệ thống.' };
  } catch {
    cacheLife('seconds');
    return { ok: false, error: UNREACHABLE };
  }
}
