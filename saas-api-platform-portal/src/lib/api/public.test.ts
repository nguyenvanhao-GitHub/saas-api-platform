import { beforeEach, describe, expect, it, vi } from 'vitest';

const cacheLife = vi.fn();
vi.mock('next/cache', () => ({ cacheLife, cacheTag: vi.fn() }));

const { getProducts, getPublicStatus } = await import('./public');

function respond(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          status,
          headers: { 'content-type': 'application/json' },
        }),
    ),
  );
}

describe('public data layer', () => {
  beforeEach(() => {
    cacheLife.mockClear();
    vi.unstubAllGlobals();
  });

  it('caches the catalogue for an hour when the API answers', async () => {
    respond(200, {
      code: 1000,
      message: 'Success',
      timestamp: '',
      data: [{ id: '1', name: 'Growth' }],
    });
    const result = await getProducts();
    expect(result).toEqual({ ok: true, data: [{ id: '1', name: 'Growth' }] });
    expect(cacheLife).toHaveBeenCalledWith('hours');
  });

  it('keeps failures out of the prerender with the shortest lifetime', async () => {
    respond(500, { status: 500, detail: 'boom' });
    const result = await getProducts();
    expect(result.ok).toBe(false);
    expect(cacheLife).toHaveBeenCalledWith('seconds');
  });

  it('turns a network error into a readable result instead of throwing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('fetch failed'))),
    );
    const result = await getPublicStatus();
    expect(result).toEqual({
      ok: false,
      error: 'Không kết nối được tới API. Vui lòng thử lại sau ít phút.',
    });
    expect(cacheLife).toHaveBeenCalledWith('seconds');
  });

  it('regenerates the status page at most every 60 seconds', async () => {
    respond(200, {
      code: 1000,
      message: 'Success',
      timestamp: '',
      data: { overallStatus: 'ALL_SYSTEMS_OPERATIONAL' },
    });
    await getPublicStatus();
    expect(cacheLife).toHaveBeenCalledWith({ stale: 30, revalidate: 60, expire: 300 });
  });
});
