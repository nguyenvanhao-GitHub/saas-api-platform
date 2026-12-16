import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { RedisService } from '../../../shared/redis/redis.service';
import { RedisTokenBucketLimiter } from './redis-token-bucket.limiter';

/**
 * Runs the Lua script against a real Redis when one is reachable (CI provides
 * a service container). Proves the property the script exists for: under
 * concurrent requests, never more tokens are handed out than the bucket holds.
 */
describe('RedisTokenBucketLimiter (real Redis)', () => {
  let redis: RedisService;
  let limiter: RedisTokenBucketLimiter;
  let available = false;

  beforeAll(async () => {
    process.env.REDIS_HOST ??= 'localhost';
    redis = new RedisService(new ConfigService());
    await redis.onModuleInit();
    available = await redis.ping();
    limiter = new RedisTokenBucketLimiter(redis);
  });

  afterAll(async () => {
    await redis.onModuleDestroy();
  });

  it('admits exactly `limit` requests out of 100 concurrent ones', async () => {
    if (!available) return console.warn('Redis not reachable, skipping');
    const key = `test:${randomUUID()}`;
    const decisions = await Promise.all(
      Array.from({ length: 100 }, () => limiter.consume(key, 10)),
    );
    expect(decisions.filter((d) => d.allowed)).toHaveLength(10);
    const rejected = decisions.find((d) => !d.allowed)!;
    expect(rejected.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(rejected.limit).toBe(10);
  });

  it('keeps separate buckets per key', async () => {
    if (!available) return console.warn('Redis not reachable, skipping');
    const a = await limiter.consume(`test:${randomUUID()}`, 1);
    const b = await limiter.consume(`test:${randomUUID()}`, 1);
    expect(a.allowed && b.allowed).toBe(true);
  });
});
