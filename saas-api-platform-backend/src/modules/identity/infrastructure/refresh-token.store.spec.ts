import { ConfigService } from '@nestjs/config';
import { RedisService } from '../../../shared/redis/redis.service';
import { RefreshTokenError, RefreshTokenStore } from './refresh-token.store';

describe('RefreshTokenStore (rotation + reuse detection)', () => {
  let store: RefreshTokenStore;
  const T0 = new Date('2026-12-17T08:00:00Z').getTime();

  /** Rotates and asserts a new refresh token came back. */
  async function next(token: string, orgId?: string): Promise<string> {
    const { token: successor } = await store.rotate(token, orgId);
    expect(successor).toEqual(expect.any(String));
    return successor as string;
  }

  beforeEach(() => {
    delete process.env.REDIS_HOST;
    jest.useFakeTimers({ now: T0 });
    store = new RefreshTokenStore(new RedisService(new ConfigService()), new ConfigService());
  });
  afterEach(() => jest.useRealTimers());

  it('rotates a token into a new one of the same family', async () => {
    const first = await store.issue('user-1', 'org-1');
    const { session, token: second } = await store.rotate(first);
    expect(session).toMatchObject({ userId: 'user-1', orgId: 'org-1' });
    expect(second).not.toBe(first);
    await expect(next(second as string)).resolves.toEqual(expect.any(String));
  });

  it('carries a new organization into the next token when switching', async () => {
    const first = await store.issue('user-1', 'org-1');
    const token = await next(first, 'org-2');
    const { session } = await store.rotate(token);
    expect(session.orgId).toBe('org-2');
  });

  it('lets a second tab use the just-rotated token within the grace period', async () => {
    const shared = await store.issue('user-1', 'org-1');
    const tabA = await next(shared);

    jest.setSystemTime(T0 + 5_000);
    const tabB = await store.rotate(shared);
    // A session, but no new cookie: the browser already holds tab A's token.
    expect(tabB.token).toBeNull();
    expect(tabB.session).toMatchObject({ userId: 'user-1', orgId: 'org-1' });

    // The family is still alive.
    await expect(next(tabA)).resolves.toEqual(expect.any(String));
  });

  it('mints exactly one successor when two refreshes race', async () => {
    const shared = await store.issue('user-1', 'org-1');
    const results = await Promise.all([store.rotate(shared), store.rotate(shared)]);
    const minted = results.map((r) => r.token).filter((t): t is string => t !== null);
    expect(minted).toHaveLength(1);
    await expect(next(minted[0])).resolves.toEqual(expect.any(String));
  });

  it('does not switch organization on a concurrent duplicate, and keeps the family', async () => {
    const shared = await store.issue('user-1', 'org-1');
    const current = await next(shared);
    await expect(store.rotate(shared, 'org-2')).rejects.toEqual(new RefreshTokenError('invalid'));
    await expect(next(current)).resolves.toEqual(expect.any(String));
  });

  it('revokes the whole family when a consumed token is replayed after the grace period', async () => {
    const stolen = await store.issue('user-1', 'org-1');
    const legit = await next(stolen);

    jest.setSystemTime(T0 + 21_000);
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
