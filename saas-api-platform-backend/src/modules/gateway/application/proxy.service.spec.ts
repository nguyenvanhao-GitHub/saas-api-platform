import { HttpStatus } from '@nestjs/common';
import { Readable } from 'stream';
import { AppException } from '../../../shared/http/app-exception';
import { CacheRedisService } from '../../../shared/redis/redis.service';
import { ApiKeyRules } from '../domain/api-key.rules';
import { CircuitBreakerRegistry } from '../domain/circuit-breaker';
import {
  CachedApiKey,
  CachedFirewallRule,
  CachedPolicy,
  CachedRoute,
  GatewayConfigRepository,
} from '../infrastructure/gateway-config.repository';
import {
  RateLimitDecision,
  RateLimiter,
  UpstreamClient,
  UpstreamError,
  UpstreamRequest,
  UpstreamResponse,
} from './ports';
import { ClientUpload, ProxyInput, ProxyService, ProxyTrace } from './proxy.service';

const KEY = `sk_live_${'a'.repeat(32)}`;

const route: CachedRoute = {
  organizationId: 'org-1',
  organizationSlug: 'acme',
  api: {
    id: 'api-1',
    slug: 'fx',
    baseUrl: 'http://upstream.test/v1',
    timeoutMs: 1000,
    cacheTtlSeconds: 0,
    rateLimitPerMinute: 100,
  },
};

const apiKey: CachedApiKey = {
  id: 'key-1',
  organizationId: 'org-1',
  allowedApis: [],
  ipWhitelist: null,
  rateLimitPerMinute: 60,
  isActive: true,
  expiresAt: null,
};

const allowed: RateLimitDecision = {
  allowed: true,
  limit: 60,
  remaining: 59,
  retryAfterSeconds: 0,
};

function jsonResponse(body: unknown, status = 200): UpstreamResponse {
  const text = JSON.stringify(body);
  return {
    status,
    headers: {
      'content-type': 'application/json',
      'content-length': String(Buffer.byteLength(text)),
      'x-sample': 'ok',
      connection: 'keep-alive',
    },
    body: Readable.from([Buffer.from(text)]),
  };
}

async function bodyOf(body: Readable | Buffer): Promise<string> {
  if (Buffer.isBuffer(body)) return body.toString('utf8');
  const chunks: Buffer[] = [];
  for await (const chunk of body) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString('utf8');
}

/** Everything the proxy depends on, replaceable per test. */
function setup(
  overrides: {
    route?: CachedRoute | null;
    key?: CachedApiKey | null;
    firewall?: CachedFirewallRule[];
    policies?: CachedPolicy[];
    rate?: RateLimitDecision;
    send?: (request: UpstreamRequest) => Promise<UpstreamResponse>;
  } = {},
) {
  const config = {
    route: jest.fn().mockResolvedValue(overrides.route === undefined ? route : overrides.route),
    apiKey: jest.fn().mockResolvedValue(overrides.key === undefined ? apiKey : overrides.key),
    firewallRules: jest.fn().mockResolvedValue(overrides.firewall ?? []),
    policies: jest.fn().mockResolvedValue(overrides.policies ?? []),
  };
  const cache = new Map<string, unknown>();
  const redis = {
    getJson: jest.fn((key: string) => Promise.resolve(cache.get(key) ?? null)),
    setJson: jest.fn((key: string, value: unknown) => {
      cache.set(key, value);
      return Promise.resolve();
    }),
  };
  const limiter: RateLimiter = { consume: jest.fn().mockResolvedValue(overrides.rate ?? allowed) };
  const upstream: UpstreamClient = {
    send: jest.fn(overrides.send ?? (() => Promise.resolve(jsonResponse({ ok: true })))),
  };
  const breakers = new CircuitBreakerRegistry({ failureThreshold: 2, openMs: 30_000 });
  const service = new ProxyService(
    config as unknown as GatewayConfigRepository,
    redis as unknown as CacheRedisService,
    limiter,
    upstream,
    breakers,
  );
  return { service, config, redis, limiter, upstream, breakers };
}

function input(overrides: Partial<ProxyInput> = {}): ProxyInput {
  return {
    orgSlug: 'acme',
    apiSlug: 'fx',
    rawPath: '/rates',
    search: 'base=USD',
    method: 'GET',
    headers: { 'x-api-key': KEY },
    body: Readable.from([]),
    clientIp: '203.0.113.7',
    requestId: 'req-1',
    protocol: 'https',
    ...overrides,
  };
}

function newTrace(): ProxyTrace {
  return { startedAt: Date.now() };
}

async function rejection(promise: Promise<unknown>): Promise<{ status: number; code: string }> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AppException);
    const exception = error as AppException;
    return {
      status: exception.getStatus(),
      code: (exception.getResponse() as { code: string }).code,
    };
  }
  throw new Error('expected the request to be rejected');
}

describe('ProxyService pipeline', () => {
  describe('routing, firewall and API key (first stage)', () => {
    it('answers 404 for an unknown organization or API', async () => {
      const { service } = setup({ route: null });
      await expect(rejection(service.handle(input(), newTrace()))).resolves.toEqual({
        status: HttpStatus.NOT_FOUND,
        code: 'GATEWAY_ROUTE_NOT_FOUND',
      });
    });

    it('blocks a denied IP before looking up the key, and records the rule', async () => {
      const { service, config } = setup({
        firewall: [{ id: 'rule-9', ruleType: 'DENY', cidrIp: '203.0.113.0/24', isActive: true }],
      });
      const trace = newTrace();
      await expect(rejection(service.handle(input(), trace))).resolves.toEqual({
        status: HttpStatus.FORBIDDEN,
        code: 'IP_BLOCKED',
      });
      expect(trace.firewallRuleId).toBe('rule-9');
      expect(config.apiKey).not.toHaveBeenCalled();
    });

    it('traces the requested path even when the request is rejected before the upstream', async () => {
      const { service } = setup();
      const trace = newTrace();
      await rejection(service.handle(input({ headers: {} }), trace));
      expect(trace.path).toBe('/rates');
    });

    it('answers 401 when the key header is missing', async () => {
      const { service } = setup();
      await expect(rejection(service.handle(input({ headers: {} }), newTrace()))).resolves.toEqual({
        status: HttpStatus.UNAUTHORIZED,
        code: 'API_KEY_MISSING',
      });
    });

    it('does not query storage for a malformed key', async () => {
      const { service, config } = setup();
      const result = await rejection(
        service.handle(input({ headers: { 'x-api-key': 'not-a-key' } }), newTrace()),
      );
      expect(result.code).toBe('API_KEY_INVALID');
      expect(config.apiKey).not.toHaveBeenCalled();
    });

    it('looks keys up by their SHA-256 hash, never the plaintext', async () => {
      const { service, config } = setup();
      await service.handle(input(), newTrace());
      expect(config.apiKey).toHaveBeenCalledWith(ApiKeyRules.hash(KEY));
    });

    it('treats a key of another organization exactly like an unknown key', async () => {
      const { service } = setup({ key: { ...apiKey, organizationId: 'org-2' } });
      await expect(rejection(service.handle(input(), newTrace()))).resolves.toEqual({
        status: HttpStatus.UNAUTHORIZED,
        code: 'API_KEY_INVALID',
      });
    });

    it.each([
      ['a revoked key', { isActive: false }, HttpStatus.UNAUTHORIZED, 'API_KEY_INVALID'],
      ['an expired key', { expiresAt: '2020-01-01T00:00:00Z' }, 401, 'API_KEY_EXPIRED'],
      ['a key scoped to other APIs', { allowedApis: ['crm'] }, 403, 'API_KEY_SCOPE'],
      ['a key for other IPs', { ipWhitelist: '10.0.0.0/8' }, 403, 'API_KEY_IP_NOT_ALLOWED'],
    ])('rejects %s', async (_label, patch, status, code) => {
      const { service } = setup({ key: { ...apiKey, ...patch } });
      await expect(rejection(service.handle(input(), newTrace()))).resolves.toEqual({
        status,
        code,
      });
    });
  });

  describe('limits (second stage)', () => {
    it('uses the stricter of the key and API limits, bucketed per key and API', async () => {
      const { service, limiter } = setup();
      await service.handle(input(), newTrace());
      expect(limiter.consume).toHaveBeenCalledWith('key-1:api-1', 60);
    });

    it('answers 429 with Retry-After and never calls the upstream', async () => {
      const { service, upstream } = setup({
        rate: { allowed: false, limit: 60, remaining: 0, retryAfterSeconds: 7 },
      });
      let thrown: AppException | undefined;
      try {
        await service.handle(input(), newTrace());
      } catch (error) {
        thrown = error as AppException;
      }
      expect(thrown?.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect(thrown?.headers['Retry-After']).toBe('7');
      expect(upstream.send).not.toHaveBeenCalled();
    });

    it('rejects bodies over 10 MB from the declared length', async () => {
      const { service } = setup();
      const result = await rejection(
        service.handle(
          input({
            method: 'POST',
            headers: { 'x-api-key': KEY, 'content-length': String(11 * 1024 * 1024) },
          }),
          newTrace(),
        ),
      );
      expect(result).toEqual({ status: HttpStatus.PAYLOAD_TOO_LARGE, code: 'PAYLOAD_TOO_LARGE' });
    });

    it('stops a body of unknown length at 10 MB without blaming the upstream', async () => {
      const { service, breakers } = setup({
        // Like undici: the call fails when its body does.
        send: async (request) => {
          await bodyOf(request.body!).catch((error: Error) => {
            throw new UpstreamError('unreachable', error.message);
          });
          return jsonResponse({});
        },
      });
      const post = (chunks: number) =>
        service.handle(
          input({
            method: 'POST',
            headers: { 'x-api-key': KEY, 'transfer-encoding': 'chunked' },
            body: Readable.from(Array<Buffer>(chunks).fill(Buffer.alloc(1024 * 1024))),
          }),
          newTrace(),
        );
      expect((await post(10)).status).toBe(200);
      for (let i = 0; i < 3; i++)
        expect(await rejection(post(11))).toEqual({
          status: HttpStatus.PAYLOAD_TOO_LARGE,
          code: 'PAYLOAD_TOO_LARGE',
        });
      expect(breakers.get('api-1').currentState).toBe('CLOSED');
    });

    it('gives up on a body of unknown length when the client leaves', async () => {
      const { service, breakers } = setup({
        send: async (request) => {
          await bodyOf(request.body!).catch((error: Error) => {
            throw new UpstreamError('unreachable', error.message);
          });
          return jsonResponse({});
        },
      });
      const body = new Readable({ read: () => undefined });
      const call = rejection(
        service.handle(
          input({
            method: 'POST',
            headers: { 'x-api-key': KEY, 'transfer-encoding': 'chunked' },
            body,
            upload: () => 'aborted',
          }),
          newTrace(),
        ),
      );
      body.push('half');
      setImmediate(() => body.destroy());
      expect((await call).code).toBe('UPSTREAM_UNAVAILABLE');
      expect(breakers.get('api-1').currentState).toBe('CLOSED');
    });

    it('rejects path traversal', async () => {
      const { service } = setup();
      const result = await rejection(
        service.handle(input({ rawPath: '/%2e%2e/admin' }), newTrace()),
      );
      expect(result).toEqual({ status: HttpStatus.BAD_REQUEST, code: 'INVALID_PATH' });
    });

    it('serves a cached GET without calling the upstream', async () => {
      const { service, upstream } = setup({
        route: { ...route, api: { ...route.api, cacheTtlSeconds: 60 } },
      });
      const first = await service.handle(input(), newTrace());
      const second = await service.handle(input(), newTrace());
      expect(first.cache).toBe('MISS');
      expect(second.cache).toBe('HIT');
      expect(await bodyOf(second.body)).toBe('{"ok":true}');
      expect(upstream.send).toHaveBeenCalledTimes(1);
    });

    it('answers without the cache when its Redis fails', async () => {
      const { service, redis } = setup({
        route: { ...route, api: { ...route.api, cacheTtlSeconds: 60 } },
      });
      redis.getJson.mockRejectedValue(new Error('Connection is closed'));
      redis.setJson.mockRejectedValue(new Error('OOM command not allowed'));
      const result = await service.handle(input(), newTrace());
      expect(result.status).toBe(200);
      expect(await bodyOf(result.body)).toBe('{"ok":true}');
    });

    it('opens the circuit after repeated upstream failures and fails fast', async () => {
      const { service, upstream } = setup({
        send: () => Promise.reject(new UpstreamError('unreachable', 'ECONNREFUSED')),
      });
      for (let i = 0; i < 2; i++) {
        const result = await rejection(service.handle(input(), newTrace()));
        expect(result.code).toBe('UPSTREAM_UNAVAILABLE');
      }
      const result = await rejection(service.handle(input(), newTrace()));
      expect(result).toEqual({
        status: HttpStatus.SERVICE_UNAVAILABLE,
        code: 'UPSTREAM_CIRCUIT_OPEN',
      });
      expect(upstream.send).toHaveBeenCalledTimes(2);
    });

    // The breaker of these tests opens after 2 failures.
    const failTwice = async (kind: 'timeout' | 'unreachable', upload: ClientUpload) => {
      const { service, breakers } = setup({
        send: () => Promise.reject(new UpstreamError(kind, 'failed')),
      });
      for (let i = 0; i < 2; i++) {
        await rejection(
          service.handle(input({ method: 'POST', upload: () => upload }), newTrace()),
        );
      }
      return breakers.get('api-1').currentState;
    };

    it.each<['timeout' | 'unreachable', ClientUpload]>([
      ['unreachable', 'aborted'],
      ['timeout', 'aborted'],
      ['timeout', 'waiting'],
    ])(
      'keeps the circuit closed when the client causes it (%s, upload %s)',
      async (kind, upload) => {
        expect(await failTwice(kind, upload)).toBe('CLOSED');
      },
    );

    it.each<['timeout' | 'unreachable', ClientUpload]>([
      ['timeout', 'complete'],
      ['timeout', 'sending'],
      ['unreachable', 'complete'],
      ['unreachable', 'waiting'],
    ])('still blames the upstream otherwise (%s, upload %s)', async (kind, upload) => {
      expect(await failTwice(kind, upload)).toBe('OPEN');
    });
  });

  describe('upstream (third stage)', () => {
    it('forwards to the upstream path with identity headers and without secrets', async () => {
      const { service, upstream } = setup();
      await service.handle(
        input({
          headers: {
            'x-api-key': KEY,
            cookie: 'session=1',
            'x-forwarded-for': '1.2.3.4',
            connection: 'keep-alive',
            accept: 'application/json',
          },
        }),
        newTrace(),
      );
      const sent = (upstream.send as jest.Mock).mock.calls[0][0] as UpstreamRequest;
      expect(sent.url.toString()).toBe('http://upstream.test/v1/rates?base=USD');
      expect(sent.timeoutMs).toBe(1000);
      expect(sent.body).toBeUndefined();
      expect(sent.headers).toMatchObject({
        accept: 'application/json',
        'x-forwarded-for': '203.0.113.7',
        'x-forwarded-proto': 'https',
        'x-request-id': 'req-1',
        'x-gateway-organization': 'acme',
      });
      expect(sent.headers).not.toHaveProperty('x-api-key');
      expect(sent.headers).not.toHaveProperty('cookie');
      expect(sent.headers).not.toHaveProperty('connection');
    });

    it('drops what belongs to one connection, in both directions', async () => {
      const { service, upstream } = setup({
        send: async () => {
          const result = jsonResponse({});
          Object.assign(result.headers, { connection: 'close, X-Hop', 'x-hop': '1' });
          return result;
        },
      });
      const result = await service.handle(
        input({
          method: 'POST',
          headers: {
            'x-api-key': KEY,
            // curl adds this to larger bodies; undici refuses to send it.
            expect: '100-continue',
            connection: 'keep-alive, X-Internal',
            'x-internal': 'secret',
          },
        }),
        newTrace(),
      );
      const sent = (upstream.send as jest.Mock).mock.calls[0][0] as UpstreamRequest;
      expect(sent.headers).not.toHaveProperty('expect');
      expect(sent.headers).not.toHaveProperty('x-internal');
      expect(result.headers).not.toHaveProperty('x-hop');
      expect(result.headers).toHaveProperty('x-sample');
    });

    it('keeps its own request id, whatever the upstream answers with', async () => {
      const { service } = setup({
        send: async () => {
          const result = jsonResponse({});
          Object.assign(result.headers, { 'x-request-id': 'theirs', 'x-correlation-id': 'c' });
          return result;
        },
      });
      const { headers } = await service.handle(input(), newTrace());
      expect(headers).not.toHaveProperty('x-request-id');
      expect(headers).not.toHaveProperty('x-correlation-id');
    });

    it('forwards the body of any method, never from or into the cache', async () => {
      const { service, upstream } = setup({
        route: { ...route, api: { ...route.api, cacheTtlSeconds: 60 } },
        send: async (request) => jsonResponse({ got: await bodyOf(request.body!) }),
      });
      for (const query of ['one', 'two']) {
        const result = await service.handle(
          input({
            headers: { 'x-api-key': KEY, 'content-length': '3' },
            body: Readable.from([Buffer.from(query)]),
          }),
          newTrace(),
        );
        expect(result.cache).toBe('BYPASS');
        expect(await bodyOf(result.body)).toBe(`{"got":"${query}"}`);
      }
      // Nothing to send: no empty stream, which some servers take for a body.
      (upstream.send as jest.Mock).mockResolvedValueOnce(jsonResponse({}));
      await service.handle(input({ method: 'DELETE' }), newTrace());
      expect((upstream.send as jest.Mock).mock.calls[2][0].body).toBeUndefined();
    });

    it('streams the response through, minus set-cookie and hop-by-hop headers', async () => {
      const { service } = setup();
      const result = await service.handle(input(), newTrace());
      expect(result.cache).toBe('BYPASS');
      expect(result.headers['X-RateLimit-Remaining']).toBe('59');
      expect(result.headers).not.toHaveProperty('set-cookie');
      expect(result.headers).not.toHaveProperty('connection');
      expect(await bodyOf(result.body)).toBe('{"ok":true}');
    });

    it('shares the plan allowance across an organization and rejects when exhausted', async () => {
      const { service, limiter } = setup({ route: { ...route, planRpm: 100 } });
      (limiter.consume as jest.Mock)
        .mockResolvedValueOnce(allowed)
        .mockResolvedValueOnce({ ...allowed, allowed: false, remaining: 0, retryAfterSeconds: 1 });
      expect(await rejection(service.handle(input(), newTrace()))).toMatchObject({ status: 429 });
      expect(limiter.consume).toHaveBeenCalledWith('org:org-1', 100);
    });

    it('separates language variants and skips authenticated requests', async () => {
      const { service } = setup({
        route: { ...route, api: { ...route.api, cacheTtlSeconds: 60 } },
      });
      for (const language of ['vi', 'en']) {
        const req = input({ headers: { 'x-api-key': KEY, 'accept-language': language } });
        expect((await service.handle(req, newTrace())).cache).toBe('MISS');
        expect((await service.handle(req, newTrace())).cache).toBe('HIT');
      }
      expect(
        (
          await service.handle(
            input({ headers: { 'x-api-key': KEY, authorization: 'Bearer example' } }),
            newTrace(),
          )
        ).cache,
      ).toBe('BYPASS');
    });
    it('keeps custom upstream identity headers in separate cache entries', async () => {
      const { service } = setup({
        route: { ...route, api: { ...route.api, cacheTtlSeconds: 60 } },
      });
      for (const id of ['one', 'two']) {
        const headers = { 'x-api-key': KEY, 'x-workspace': id };
        expect((await service.handle(input({ headers }), newTrace())).cache).toBe('MISS');
        expect(
          (await service.handle(input({ headers, requestId: 'another' }), newTrace())).cache,
        ).toBe('HIT');
      }
    });
    it('shares an entry between callers whose requests differ only in who is asking', async () => {
      const { service, config, upstream } = setup({
        route: { ...route, api: { ...route.api, cacheTtlSeconds: 60 } },
      });
      expect((await service.handle(input(), newTrace())).cache).toBe('MISS');
      config.apiKey.mockResolvedValue({ ...apiKey, id: 'key-2' });
      const other = input({
        clientIp: '198.51.100.9',
        requestId: 'req-2',
        headers: {
          'x-api-key': KEY,
          'user-agent': 'PostmanRuntime/7.43',
          'x-real-ip': '198.51.100.9',
          referer: 'https://app.example.test/',
          traceparent: '00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01',
          'sec-ch-ua-platform': '"Windows"',
        },
      });
      expect((await service.handle(other, newTrace())).cache).toBe('HIT');
      expect(upstream.send).toHaveBeenCalledTimes(1);
    });
    it('does not share a response whose upstream varies on the caller', async () => {
      const { service } = setup({
        route: { ...route, api: { ...route.api, cacheTtlSeconds: 60 } },
        send: async () => {
          const result = jsonResponse({});
          result.headers.vary = 'User-Agent';
          return result;
        },
      });
      for (let i = 0; i < 2; i++)
        expect((await service.handle(input(), newTrace())).cache).toBe('BYPASS');
    });
    it.each(['cache-control', 'vary', 'set-cookie'])(
      'rejects unsafe shared caching for %s',
      async (name) => {
        const { service } = setup({
          route: { ...route, api: { ...route.api, cacheTtlSeconds: 60 } },
          send: async () => {
            const result = jsonResponse({});
            result.headers[name] = 'private';
            return result;
          },
        });
        expect((await service.handle(input(), newTrace())).cache).toBe('BYPASS');
      },
    );
    it('blocks uninspectable content under mandatory masking', async () => {
      const { service } = setup({
        policies: [
          {
            id: '1',
            endpointPath: '/rates',
            httpMethod: 'GET',
            isPiiMaskingEnabled: true,
            isActive: true,
          },
        ],
        send: async () => {
          const result = jsonResponse({});
          result.headers['content-encoding'] = 'gzip';
          return result;
        },
      });
      expect(await rejection(service.handle(input(), newTrace()))).toMatchObject({
        code: 'PII_INSPECTION_REQUIRED',
      });
    });

    it('masks PII when the endpoint policy asks for it', async () => {
      const { service } = setup({
        policies: [
          {
            id: 'p-1',
            endpointPath: '/rates',
            httpMethod: 'GET',
            isPiiMaskingEnabled: true,
            isActive: true,
          },
        ],
        send: () => Promise.resolve(jsonResponse({ email: 'jane.doe@example.com' })),
      });
      const result = await service.handle(input(), newTrace());
      const text = await bodyOf(result.body);
      expect(text).not.toContain('jane.doe@example.com');
      expect(result.headers).not.toHaveProperty('content-length');
    });

    it('passes an answer without a body through masking, but not a body of unknown type', async () => {
      const respond = (text: string) => ({
        policies: [
          {
            id: 'p-1',
            endpointPath: '/**',
            httpMethod: '*',
            isPiiMaskingEnabled: true,
            isActive: true,
          },
        ],
        send: () =>
          Promise.resolve({
            status: 201,
            headers: { location: '/rates/9' },
            body: Readable.from(text ? [Buffer.from(text)] : []),
          }),
      });
      const created = await setup(respond('')).service.handle(input(), newTrace());
      expect(created).toMatchObject({ status: 201, headers: { location: '/rates/9' } });
      expect(await bodyOf(created.body)).toBe('');
      expect(
        await rejection(setup(respond('jane@example.com')).service.handle(input(), newTrace())),
      ).toEqual({ status: HttpStatus.BAD_GATEWAY, code: 'PII_INSPECTION_REQUIRED' });
    });

    it.each([
      ['other side closed', 'UND_ERR_SOCKET', HttpStatus.BAD_GATEWAY, 'UPSTREAM_UNAVAILABLE'],
      ['body timeout', 'UND_ERR_BODY_TIMEOUT', HttpStatus.GATEWAY_TIMEOUT, 'UPSTREAM_TIMEOUT'],
    ])(
      'reports a body that breaks off while it is inspected (%s)',
      async (message, code, status, expected) => {
        const { service } = setup({
          route: { ...route, api: { ...route.api, cacheTtlSeconds: 60 } },
          send: () =>
            Promise.resolve({
              status: 200,
              headers: { 'content-type': 'application/json' },
              body: Readable.from(
                (async function* () {
                  yield Buffer.from('{"rates":');
                  throw Object.assign(new Error(message), { code });
                })(),
              ),
            }),
        });
        expect(await rejection(service.handle(input(), newTrace()))).toEqual({
          status,
          code: expected,
        });
      },
    );

    it.each([
      ['timeout', HttpStatus.GATEWAY_TIMEOUT, 'UPSTREAM_TIMEOUT'],
      ['blocked', HttpStatus.BAD_GATEWAY, 'UPSTREAM_BLOCKED'],
      ['unreachable', HttpStatus.BAD_GATEWAY, 'UPSTREAM_UNAVAILABLE'],
    ] as const)('maps a %s failure to %s', async (kind, status, code) => {
      const { service } = setup({ send: () => Promise.reject(new UpstreamError(kind, kind)) });
      await expect(rejection(service.handle(input(), newTrace()))).resolves.toEqual({
        status,
        code,
      });
    });

    const oversized = () => ({
      status: 200,
      headers: { 'content-type': 'text/plain' },
      body: Readable.from([Buffer.alloc(1024 * 1024, 'a'), Buffer.from('b'), Buffer.from('c')]),
    });

    it('passes an answer too large for the cache on, whole and uncached', async () => {
      const { service, redis } = setup({
        route: { ...route, api: { ...route.api, cacheTtlSeconds: 60 } },
        send: () => Promise.resolve(oversized()),
      });
      const result = await service.handle(input(), newTrace());
      expect(result.cache).toBe('BYPASS');
      const text = await bodyOf(result.body);
      expect(text).toHaveLength(1024 * 1024 + 2);
      expect(text.endsWith('abc')).toBe(true);
      expect(redis.setJson).not.toHaveBeenCalled();
    });

    it('closes the upstream when the client leaves before reading such an answer', async () => {
      const answer = oversized();
      const { service } = setup({
        route: { ...route, api: { ...route.api, cacheTtlSeconds: 60 } },
        send: () => Promise.resolve(answer),
      });
      const result = await service.handle(input(), newTrace());
      (result.body as Readable).destroy();
      await new Promise((resolve) => setImmediate(resolve));
      expect(answer.body.destroyed).toBe(true);
    });

    it('refuses an oversized answer it must mask', async () => {
      const answer = oversized();
      const { service } = setup({
        policies: [
          {
            id: 'p-1',
            endpointPath: '/**',
            httpMethod: '*',
            isPiiMaskingEnabled: true,
            isActive: true,
          },
        ],
        send: () => Promise.resolve(answer),
      });
      expect(await rejection(service.handle(input(), newTrace()))).toEqual({
        status: HttpStatus.BAD_GATEWAY,
        code: 'UPSTREAM_RESPONSE_TOO_LARGE',
      });
      await new Promise((resolve) => setImmediate(resolve));
      expect(answer.body.destroyed).toBe(true);
    });

    it('reports the allowance on errors too, once the key is accepted', async () => {
      const { service } = setup({
        send: () => Promise.reject(new UpstreamError('timeout', 'slow')),
      });
      for (const request of [input(), input({ rawPath: '/..' }), input(), input()]) {
        const error = (await service
          .handle(request, newTrace())
          .catch((thrown: unknown) => thrown)) as AppException;
        expect(error.headers).toMatchObject({
          'X-RateLimit-Limit': '60',
          'X-RateLimit-Remaining': '59',
        });
      }
    });

    it('fills the trace with the time spent in each stage', async () => {
      const { service } = setup();
      const trace = newTrace();
      await service.handle(input(), trace);
      expect(trace).toMatchObject({
        organizationId: 'org-1',
        upstreamApiId: 'api-1',
        apiKeyId: 'key-1',
        path: '/rates',
      });
      expect(trace.authMs).toEqual(expect.any(Number));
      expect(trace.preUpstreamMs).toBeGreaterThanOrEqual(trace.authMs ?? 0);
    });
  });
});
