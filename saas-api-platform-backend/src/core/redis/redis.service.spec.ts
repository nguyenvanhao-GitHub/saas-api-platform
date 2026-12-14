import { ConfigService } from '@nestjs/config';
import { RedisService } from './redis.service';

describe('RedisService (in-memory fallback)', () => {
  let service: RedisService;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    service = new RedisService(new ConfigService());
  });

  it('supports JSON caching, prefix invalidation, rate-limit incr, and JWT blacklist', async () => {
    await service.setJson('cache:products:all', [{ code: 'P1' }], 60);
    expect(await service.getJson('cache:products:all')).toEqual([
      { code: 'P1' },
    ]);

    await service.delByPrefix('cache:products:');
    expect(await service.getJson('cache:products:all')).toBeNull();

    expect(await service.incr('ratelimit:u1:1', 60)).toBe(1);
    expect(await service.incr('ratelimit:u1:1', 60)).toBe(2);

    expect(await service.isTokenBlacklisted('tok_abc')).toBe(false);
    await service.blacklistToken('tok_abc', 60);
    expect(await service.isTokenBlacklisted('tok_abc')).toBe(true);
  });
});
