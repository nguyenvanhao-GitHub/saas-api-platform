import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../../shared/redis/redis.service';
import { RefreshTokenError, RefreshTokenStore } from './refresh-token.store';

describe('RefreshTokenStore (rotation + reuse detection)', () => {
  let store: RefreshTokenStore;

  beforeEach(() => {
    delete process.env.REDIS_HOST;
    store = new RefreshTokenStore(new RedisService(new ConfigService()), new ConfigService());
  });

  it('rotates a token into a new one of the same family', async () => {
    const first = await store.issue('user-1', 'org-1');
    const { session, token: second } = await store.rotate(first);
    expect(session).toMatchObject({ userId: 'user-1', orgId: 'org-1' });
    expect(second).not.toBe(first);
    await expect(store.rotate(second)).resolves.toBeDefined();
  });

  it('carries a new organization into the next token when switching', async () => {
    const first = await store.issue('user-1', 'org-1');
    const { token } = await store.rotate(first, 'org-2');
    const { session } = await store.rotate(token);
    expect(session.orgId).toBe('org-2');
  });

  it('revokes the whole family when a consumed token is replayed', async () => {
    const stolen = await store.issue('user-1', 'org-1');
    const { token: legit } = await store.rotate(stolen);

    await expect(store.rotate(stolen)).rejects.toEqual(new RefreshTokenError('reused'));
    // The legitimate holder is logged out too: the family is gone.
    await expect(store.rotate(legit)).rejects.toBeInstanceOf(RefreshTokenError);
  });

  it('rejects unknown and revoked tokens', async () => {
    await expect(store.rotate('not-a-token')).rejects.toEqual(new RefreshTokenError('invalid'));
    const token = await store.issue('user-1', 'org-1');
    await store.revoke(token);
    await expect(store.rotate(token)).rejects.toBeInstanceOf(RefreshTokenError);
  });
});
