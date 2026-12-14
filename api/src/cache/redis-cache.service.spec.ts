import { ConfigService } from '@nestjs/config';
import { RedisCacheService } from '../cache/redis-cache.service';

describe('RedisCacheService (in-memory fallback)', () => {
  let service: RedisCacheService;

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
    const config = new ConfigService({ REDIS_TTL_SECONDS: '60' });
    service = new RedisCacheService(config);
  });

  it('stores, retrieves, and invalidates keys by prefix', async () => {
    await service.set('tickets:list:1', { items: [1, 2] }, 60);
    await service.set('tickets:stats', { OPEN: 2 }, 60);
    await service.set('other:key', { ok: true }, 60);

    expect(await service.get('tickets:list:1')).toEqual({ items: [1, 2] });

    await service.delByPrefix('tickets:');

    expect(await service.get('tickets:list:1')).toBeNull();
    expect(await service.get('tickets:stats')).toBeNull();
    expect(await service.get('other:key')).toEqual({ ok: true });
  });
});
