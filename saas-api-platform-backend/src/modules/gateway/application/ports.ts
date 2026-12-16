import { Readable } from 'stream';

// ---- Rate limiting -------------------------------------------------------

export const RATE_LIMITER = Symbol('RATE_LIMITER');

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  /** Takes one token from the bucket identified by `key`. */
  consume(key: string, limitPerMinute: number): Promise<RateLimitDecision>;
}

// ---- Upstream HTTP -------------------------------------------------------

export const UPSTREAM_CLIENT = Symbol('UPSTREAM_CLIENT');

export type HeaderMap = Record<string, string | string[]>;

export interface UpstreamRequest {
  url: URL;
  method: string;
  headers: HeaderMap;
  body?: Readable;
  timeoutMs: number;
}

export interface UpstreamResponse {
  status: number;
  headers: HeaderMap;
  body: Readable;
}

export type UpstreamFailure = 'timeout' | 'unreachable' | 'blocked';

export class UpstreamError extends Error {
  constructor(
    public readonly kind: UpstreamFailure,
    message: string,
  ) {
    super(message);
  }
}

export interface UpstreamClient {
  send(request: UpstreamRequest): Promise<UpstreamResponse>;
}
