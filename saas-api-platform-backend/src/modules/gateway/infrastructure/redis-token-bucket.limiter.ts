import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { RedisService } from '../../../shared/redis/redis.service';
import { RateLimitDecision, RateLimiter } from '../application/ports';
import { bucketForLimit, BucketState, takeToken } from '../domain/token-bucket.rules';

/**
 * Same arithmetic as `takeToken()`, executed inside Redis.
 *
 * Why Lua: "read tokens, compute, write tokens" must be atomic. With plain
 * GET + SET two gateway instances can both read 1 token and both let a request
 * through. A script runs as a single command, so concurrent callers are
 * serialised by Redis itself. The clock comes from Redis (TIME), so app
 * servers with drifting clocks still agree.
 *
 * KEYS[1] bucket key, ARGV[1] capacity, ARGV[2] refill per ms, ARGV[3] cost.
 * Returns { allowed (0|1), remaining tokens (floored), retry after ms }.
 */
export const TOKEN_BUCKET_LUA = `
local capacity = tonumber(ARGV[1])
local refill_per_ms = tonumber(ARGV[2])
local cost = tonumber(ARGV[3])
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)

local data = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(data[1])
local ts = tonumber(data[2])
if tokens == nil then
  tokens = capacity
  ts = now
end

tokens = math.min(capacity, tokens + math.max(0, now - ts) * refill_per_ms)

local allowed = 0
local retry_after = 0
if tokens >= cost then
  tokens = tokens - cost
  allowed = 1
else
  retry_after = math.ceil((cost - tokens) / refill_per_ms)
end

redis.call('HSET', KEYS[1], 'tokens', tostring(tokens), 'ts', tostring(now))
-- An idle bucket refills completely after capacity / rate ms; then it can go.
redis.call('PEXPIRE', KEYS[1], math.ceil(capacity / refill_per_ms) + 1000)
return { allowed, math.floor(tokens), retry_after }
`;

@Injectable()
export class RedisTokenBucketLimiter implements RateLimiter {
  private readonly logger = new Logger(RedisTokenBucketLimiter.name);
  /** Used only when Redis is down, so the gateway degrades instead of failing. */
  private readonly local = new Map<string, BucketState>();

  constructor(private readonly redis: RedisService) {}

  async consume(key: string, limitPerMinute: number): Promise<RateLimitDecision> {
    const params = bucketForLimit(limitPerMinute);
    const client = this.redis.getClient();

    if (client) {
      try {
        const [allowed, remaining, retryAfterMs] = (await client.eval(
          TOKEN_BUCKET_LUA,
          1,
          `tb:${key}`,
          params.capacity,
          params.refillPerMs,
          1,
        )) as [number, number, number];
        return {
          allowed: allowed === 1,
          limit: params.capacity,
          remaining,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      } catch (error) {
        this.logger.warn(`Token bucket script failed: ${(error as Error).message}`);
      }
    }

    if (process.env.NODE_ENV === 'production') throw new ServiceUnavailableException();
    if (this.local.size >= 10000 && !this.local.has(key))
      this.local.delete(this.local.keys().next().value!);
    const decision = takeToken(this.local.get(key) ?? null, Date.now(), params);
    this.local.set(key, decision.state);
    return {
      allowed: decision.allowed,
      limit: params.capacity,
      remaining: decision.remaining,
      retryAfterSeconds: Math.ceil(decision.retryAfterMs / 1000),
    };
  }
}
