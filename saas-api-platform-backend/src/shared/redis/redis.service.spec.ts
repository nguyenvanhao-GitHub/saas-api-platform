import { ConfigService } from '@nestjs/config';
import { RedisService } from './redis.service';

describe('RedisService (in-memory fallback)', () => {
  let service: RedisService;

  beforeEach(() => {
    delete process.env.REDIS_HOST;
    service = new RedisService(new ConfigService());
  });

  it('supports JSON caching, prefix invalidation, rate-limit incr, and JWT blacklist', async () => {
    await service.setJson('cache:products:all', [{ code: 'P1' }], 60);
    expect(await service.getJson('cache:products:all')).toEqual([{ code: 'P1' }]);

    await service.delByPrefix('cache:products:');
    expect(await service.getJson('cache:products:all')).toBeNull();

    expect(await service.incr('ratelimit:u1:1', 60)).toBe(1);
    expect(await service.incr('ratelimit:u1:1', 60)).toBe(2);

    expect(await service.isTokenBlacklisted('tok_abc')).toBe(false);
    await service.blacklistToken('tok_abc', 60);
    expect(await service.isTokenBlacklisted('tok_abc')).toBe(true);
  });

  it('drops the oldest entries instead of growing with every cached answer', async () => {
    const megabyte = 'x'.repeat(1024 * 1024);
    for (let i = 0; i < 40; i++) await service.set(`gwc:${i}`, megabyte, 60);
    expect(await service.get('gwc:0')).toBeNull();
    expect(await service.get('gwc:39')).toBe(megabyte);
    const kept = await Promise.all(Array.from({ length: 40 }, (_, i) => service.get(`gwc:${i}`)));
    expect(kept.filter(Boolean)).toHaveLength(32);
    // Room freed by deleting is room again.
    await service.delByPrefix('gwc:');
    await service.set('gwc:new', megabyte, 60);
    expect(await service.get('gwc:new')).toBe(megabyte);
  });
});
