import { CircuitBreaker, CircuitBreakerRegistry } from './circuit-breaker';

describe('CircuitBreaker', () => {
  let now = 0;
  const clock = () => now;
  const make = () => new CircuitBreaker({ failureThreshold: 3, openMs: 10_000 }, clock);

  beforeEach(() => {
    now = 1_000_000;
  });

  it('stays closed until the failure threshold is reached', () => {
    const breaker = make();
    breaker.onFailure();
    breaker.onFailure();
    expect(breaker.currentState).toBe('CLOSED');
    expect(breaker.tryAcquire().allowed).toBe(true);
    breaker.onFailure();
    expect(breaker.currentState).toBe('OPEN');
  });

  it('resets the failure count after a success', () => {
    const breaker = make();
    breaker.onFailure();
    breaker.onFailure();
    breaker.onSuccess();
    breaker.onFailure();
    breaker.onFailure();
    expect(breaker.currentState).toBe('CLOSED');
  });

  it('fails fast while open and says how long to wait', () => {
    const breaker = make();
    for (let i = 0; i < 3; i++) breaker.onFailure();
    now += 4_000;
    expect(breaker.tryAcquire()).toEqual({ allowed: false, retryAfterMs: 6_000 });
  });

  it('lets exactly one probe through once the open period has passed', () => {
    const breaker = make();
    for (let i = 0; i < 3; i++) breaker.onFailure();
    now += 10_000;
    expect(breaker.tryAcquire().allowed).toBe(true);
    expect(breaker.currentState).toBe('HALF_OPEN');
    expect(breaker.tryAcquire().allowed).toBe(false);
  });

  it('closes after a successful probe', () => {
    const breaker = make();
    for (let i = 0; i < 3; i++) breaker.onFailure();
    now += 10_000;
    breaker.tryAcquire();
    breaker.onSuccess();
    expect(breaker.currentState).toBe('CLOSED');
    expect(breaker.tryAcquire().allowed).toBe(true);
  });

  it('ignores abandoned calls and hands their probe slot to the next one', () => {
    const breaker = make();
    for (let i = 0; i < 5; i++) breaker.onAbandoned();
    expect(breaker.currentState).toBe('CLOSED');

    for (let i = 0; i < 3; i++) breaker.onFailure();
    now += 10_000;
    breaker.tryAcquire();
    breaker.onAbandoned();
    expect(breaker.currentState).toBe('HALF_OPEN');
    expect(breaker.tryAcquire().allowed).toBe(true);
  });

  it('re-opens straight away when the probe fails', () => {
    const breaker = make();
    for (let i = 0; i < 3; i++) breaker.onFailure();
    now += 10_000;
    breaker.tryAcquire();
    breaker.onFailure();
    expect(breaker.currentState).toBe('OPEN');
    expect(breaker.tryAcquire()).toEqual({ allowed: false, retryAfterMs: 10_000 });
  });
});

describe('CircuitBreakerRegistry', () => {
  it('keeps one breaker per upstream API', () => {
    const registry = new CircuitBreakerRegistry({ failureThreshold: 1, openMs: 1000 });
    registry.get('api-1').onFailure();
    expect(registry.get('api-1').currentState).toBe('OPEN');
    expect(registry.get('api-2').currentState).toBe('CLOSED');
    expect(registry.get('api-1')).toBe(registry.get('api-1'));
  });
});
