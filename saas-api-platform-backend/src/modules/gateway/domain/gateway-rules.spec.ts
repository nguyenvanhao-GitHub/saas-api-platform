import { ApiKeyRules } from './api-key.rules';
import { CircuitBreaker } from './circuit-breaker';
import {
  buildUpstreamUrl,
  InvalidPathError,
  matchesPathPattern,
  normalizeProxyPath,
  pickPolicy,
} from './path.rules';
import { bucketForLimit, BucketState, takeToken } from './token-bucket.rules';

describe('ApiKeyRules', () => {
  it('generates keys that pass validation and hashes deterministically', () => {
    const key = ApiKeyRules.generate();
    expect(ApiKeyRules.looksValid(key)).toBe(true);
    expect(ApiKeyRules.hash(key)).toHaveLength(64);
    expect(ApiKeyRules.hash(key)).toBe(ApiKeyRules.hash(key));
    expect(ApiKeyRules.prefix(key)).toBe(key.slice(0, 12));
    expect(ApiKeyRules.looksValid('sk_live_short')).toBe(false);
  });

  it('applies scopes, IP whitelist and expiry', () => {
    expect(ApiKeyRules.allowsApi([], 'fx-rates')).toBe(true);
    expect(ApiKeyRules.allowsApi(['weather'], 'fx-rates')).toBe(false);
    expect(ApiKeyRules.allowsIp('10.0.0.0/8, 203.0.113.5', '203.0.113.5')).toBe(true);
    expect(ApiKeyRules.allowsIp('10.0.0.0/8', '8.8.8.8')).toBe(false);
    expect(ApiKeyRules.allowsIp(null, '8.8.8.8')).toBe(true);
    expect(ApiKeyRules.isExpired(new Date(Date.now() - 1000))).toBe(true);
    expect(ApiKeyRules.isExpired(null)).toBe(false);
  });
});

describe('token bucket', () => {
  const params = bucketForLimit(60); // 60 req/min = 1 token per second, burst 60

  it('allows a full burst, then rejects with a precise retry delay', () => {
    let state: BucketState | null = null;
    for (let i = 0; i < 60; i++) {
      const decision = takeToken(state, 0, params);
      expect(decision.allowed).toBe(true);
      state = decision.state;
    }
    const rejected = takeToken(state, 0, params);
    expect(rejected.allowed).toBe(false);
    expect(rejected.retryAfterMs).toBe(1000);
  });

  it('refills continuously instead of resetting at a window boundary', () => {
    let state = takeToken(null, 0, { capacity: 2, refillPerMs: 1 / 1000 }).state;
    state = takeToken(state, 0, { capacity: 2, refillPerMs: 1 / 1000 }).state;
    expect(takeToken(state, 500, { capacity: 2, refillPerMs: 1 / 1000 }).allowed).toBe(false);
    expect(takeToken(state, 1000, { capacity: 2, refillPerMs: 1 / 1000 }).allowed).toBe(true);
  });

  it('never refills beyond capacity', () => {
    const decision = takeToken({ tokens: 0, updatedAtMs: 0 }, 10 * 60_000, params);
    expect(decision.remaining).toBe(59);
  });
});

describe('path rules', () => {
  it('normalises paths and blocks traversal', () => {
    expect(normalizeProxyPath('v1//rates')).toBe('/v1/rates');
    expect(normalizeProxyPath('')).toBe('/');
    expect(normalizeProxyPath('//')).toBe('/');
    expect(() => normalizeProxyPath('v1/../admin')).toThrow(InvalidPathError);
    expect(() => normalizeProxyPath('v1/%2e%2e/admin')).toThrow(InvalidPathError);
    expect(() => normalizeProxyPath('v1/..%2Fadmin')).toThrow(InvalidPathError);
    expect(() => normalizeProxyPath('v1/..%5Cadmin')).toThrow(InvalidPathError);
    expect(() => normalizeProxyPath('%E0%A4%A')).toThrow(InvalidPathError);
  });

  it('forwards the path as the client wrote it', () => {
    // A slash at the end is another address for many servers, and so is an encoded one.
    expect(normalizeProxyPath('/v1/rates/')).toBe('/v1/rates/');
    expect(normalizeProxyPath('/projects/acme%2Fshop/files')).toBe('/projects/acme%2Fshop/files');
    expect(normalizeProxyPath('/things:batchGet/a+b/a%2Bb/x@y')).toBe(
      '/things:batchGet/a+b/a%2Bb/x@y',
    );
    expect(normalizeProxyPath('/tỷ giá')).toBe('/t%E1%BB%B7%20gi%C3%A1');
    expect(
      buildUpstreamUrl('https://api.example.com/v1', '/projects/acme%2Fshop/', '').pathname,
    ).toBe('/v1/projects/acme%2Fshop/');
  });

  it('keeps the upstream host whatever the caller sends', () => {
    const url = buildUpstreamUrl(
      'https://api.example.com/base/',
      normalizeProxyPath('//evil.com/x'),
      '?a=1',
    );
    expect(url.toString()).toBe('https://api.example.com/base/evil.com/x?a=1');
  });

  it('matches glob patterns and picks the most specific policy', () => {
    expect(matchesPathPattern('/customers/*', '/customers/42')).toBe(true);
    expect(matchesPathPattern('/customers/*', '/customers/42/orders')).toBe(false);
    expect(matchesPathPattern('/customers/**', '/customers/42/orders')).toBe(true);

    const policies = [
      { id: 'any', endpointPath: '/**', httpMethod: '*', isActive: true },
      { id: 'get-customer', endpointPath: '/customers/*', httpMethod: 'GET', isActive: true },
      { id: 'off', endpointPath: '/customers/42', httpMethod: 'GET', isActive: false },
    ];
    expect(pickPolicy(policies, 'GET', '/customers/42')?.id).toBe('get-customer');
    expect(pickPolicy(policies, 'POST', '/customers/42')?.id).toBe('any');
  });

  it('never lets a broader rule switch off masking on a narrower path', () => {
    const rule = (id: string, httpMethod: string, endpointPath: string, masked: boolean) => ({
      id,
      httpMethod,
      endpointPath,
      isPiiMaskingEnabled: masked,
      isActive: true,
    });
    const pick = (path: string, ...policies: ReturnType<typeof rule>[]) =>
      pickPolicy(policies, 'GET', path)?.id;

    const customers = rule('customers', '*', '/customers/*', true);
    // A method on a rule for everything, or a longer text, does not make it narrower.
    expect(pick('/customers/1', rule('all', 'GET', '/**', false), customers)).toBe('customers');
    expect(pick('/customers/1', rule('stars', '*', '/*/**', false), customers)).toBe('customers');
    // An exception for one path still works, on that path only.
    const open = rule('open', '*', '/customers/public', false);
    expect(pick('/customers/public', customers, open)).toBe('open');
    expect(pick('/customers/2', customers, open)).toBe('customers');
    expect(
      pick(
        '/customers',
        rule('tree', '*', '/customers/**', false),
        rule('list', '*', '/customers', true),
      ),
    ).toBe('list');
    // Two rules for the same path: the one that protects wins, in any order.
    const off = rule('off', '*', '/customers/*', false);
    expect(pick('/customers/1', off, customers)).toBe('customers');
    expect(pick('/customers/1', customers, off)).toBe('customers');
    // Neither changing the case of the URL nor encoding it is a way around it.
    expect(pick('/Customers/1', customers)).toBe('customers');
    expect(pick('/c%75stomers/1', customers)).toBe('customers');
    expect(pick('/customers%2F1', customers, rule('all', '*', '/**', false))).toBe('customers');
    expect(pick('/customers/a%2Fb', customers)).toBe('customers');
    expect(pick('/customers/1/', customers)).toBe('customers');
    expect(pick(normalizeProxyPath('/customers;x/1'), customers)).toBeUndefined();
    expect(normalizeProxyPath('/customers;x/1')).toBe('/customers%3Bx/1');
  });
});

describe('CircuitBreaker', () => {
  it('opens after repeated failures, probes once, then closes on success', () => {
    let now = 0;
    const breaker = new CircuitBreaker({ failureThreshold: 3, openMs: 10_000 }, () => now);

    for (let i = 0; i < 3; i++) {
      expect(breaker.tryAcquire().allowed).toBe(true);
      breaker.onFailure();
    }
    expect(breaker.currentState).toBe('OPEN');
    expect(breaker.tryAcquire()).toEqual({ allowed: false, retryAfterMs: 10_000 });

    now = 10_000;
    expect(breaker.tryAcquire().allowed).toBe(true); // the single probe
    expect(breaker.tryAcquire().allowed).toBe(false); // others wait for it
    breaker.onSuccess();
    expect(breaker.currentState).toBe('CLOSED');
  });

  it('re-opens immediately when the probe fails', () => {
    let now = 0;
    const breaker = new CircuitBreaker({ failureThreshold: 1, openMs: 1000 }, () => now);
    breaker.tryAcquire();
    breaker.onFailure();
    now = 1000;
    breaker.tryAcquire();
    breaker.onFailure();
    expect(breaker.currentState).toBe('OPEN');
  });
});
