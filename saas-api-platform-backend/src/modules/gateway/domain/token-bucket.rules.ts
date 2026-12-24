/**
 * Token bucket rate limiting.
 *
 * A bucket holds up to `capacity` tokens and refills continuously at
 * `refillPerMs`. Each request takes one token. Compared with a fixed
 * per-minute counter this allows short bursts while still enforcing the
 * average rate, and it has no window boundary where a client can fire twice
 * the limit (59th second of one minute + 1st second of the next).
 *
 * This pure function is the reference implementation: the Redis Lua script in
 * `infrastructure/redis-token-bucket.limiter.ts` implements exactly the same
 * arithmetic so it can run atomically next to the data.
 */
export interface BucketState {
  tokens: number;
  updatedAtMs: number;
}

export interface BucketDecision {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
  state: BucketState;
}

export interface BucketParams {
  capacity: number;
  refillPerMs: number;
}

/** A limit of N requests/minute: burst up to N, refill N tokens per 60 s. */
export function bucketForLimit(limitPerMinute: number): BucketParams {
  const capacity = Math.max(1, Math.floor(limitPerMinute));
  return { capacity, refillPerMs: capacity / 60_000 };
}

export function takeToken(
  state: BucketState | null,
  nowMs: number,
  { capacity, refillPerMs }: BucketParams,
  cost = 1,
): BucketDecision {
  const previous = state ?? { tokens: capacity, updatedAtMs: nowMs };
  const elapsed = Math.max(0, nowMs - previous.updatedAtMs);
  const tokens = Math.min(capacity, previous.tokens + elapsed * refillPerMs);

  if (tokens >= cost) {
    const next = { tokens: tokens - cost, updatedAtMs: nowMs };
    return { allowed: true, remaining: Math.floor(next.tokens), retryAfterMs: 0, state: next };
  }
  return {
    allowed: false,
    remaining: 0,
    retryAfterMs: Math.ceil((cost - tokens) / refillPerMs),
    state: { tokens, updatedAtMs: nowMs },
  };
}
