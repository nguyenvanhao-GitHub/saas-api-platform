import 'server-only';
import createClient from 'openapi-fetch';
import { config } from '@/lib/config';
import type { components, paths } from './schema';

export type Product = components['schemas']['ProductResponse'];
export type Quote = components['schemas']['QuoteResponse'];
export type QuoteRequest = components['schemas']['CalculateQuoteDto'];
export type PublicStatus = components['schemas']['PublicStatusResponse'];
export type ServiceStatus = components['schemas']['ServiceStatusResponse'];

const TIMEOUT_MS = 5000;

/**
 * Typed client generated from contracts/openapi.json (`npm run gen:api`).
 * The paths in `paths` include the /api/v1 prefix, so the base URL is the origin.
 */
export const api = createClient<paths>({
  baseUrl: config.apiBaseUrl.replace(/\/api\/v1\/?$/, ''),
  headers: { Accept: 'application/json' },
  // Look fetch up on every call rather than once at import, so the current
  // global (Next's instrumented fetch, or a test double) is the one used.
  // An API that accepts the call but never answers counts as unreachable.
  fetch: (request) => globalThis.fetch(request, { signal: AbortSignal.timeout(TIMEOUT_MS) }),
});

/**
 * Expected failures are returned, not thrown: these values cross the
 * 'use cache' boundary, where custom error classes do not survive.
 */
export type DataError = 'unreachable' | 'failed';
export type Result<T> = { ok: true; data: T } | { ok: false; error: DataError };

/** The backend answers with RFC 7807 problem details; keep only what a person can read. */
export function problemMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object' && 'detail' in error && typeof error.detail === 'string') {
    return error.detail;
  }
  return fallback;
}
