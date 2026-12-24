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
    const result = await getProducts('vi');
    expect(result).toEqual({ ok: true, data: [{ id: '1', name: 'Growth' }] });
    expect(cacheLife).toHaveBeenCalledWith('hours');
  });

  it('asks the API in the language of the page', async () => {
    respond(200, { code: 1000, message: 'Success', timestamp: '', data: [] });
    await getProducts('ja');
    const [request] = vi.mocked(fetch).mock.calls[0];
    expect(new Request(request).headers.get('accept-language')).toBe('ja');
  });

  it('keeps failures out of the prerender with the shortest lifetime', async () => {
    respond(500, { status: 500, detail: 'boom' });
    const result = await getProducts('vi');
    expect(result).toEqual({ ok: false, error: 'failed' });
    expect(cacheLife).toHaveBeenCalledWith('seconds');
  });

  it('turns a network error into a readable result instead of throwing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('fetch failed'))),
    );
    const result = await getPublicStatus();
    // A code, not a sentence: each page words it in its own language.
    expect(result).toEqual({ ok: false, error: 'unreachable', checkedAt: expect.any(String) });
    expect(cacheLife).toHaveBeenCalledWith('seconds');
  });

  it('gives up on an API that does not answer within 5 seconds', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
    vi.stubGlobal(
      'fetch',
      // Like the real one, it only ends early when its signal says so.
      vi.fn((_request: Request, init?: RequestInit) =>
        init?.signal?.aborted
          ? Promise.reject(new DOMException('Timed out', 'TimeoutError'))
          : new Promise(() => {}),
      ),
    );
    expect(await getPublicStatus()).toMatchObject({ ok: false, error: 'unreachable' });
    expect(timeout).toHaveBeenCalledWith(5000);
    timeout.mockRestore();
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
