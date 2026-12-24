export type BreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface BreakerOptions {
  /** Consecutive failures that open the circuit. */
  failureThreshold: number;
  /** How long the circuit stays open before letting one probe through. */
  openMs: number;
}

/**
 * Circuit breaker per upstream API.
 *
 * CLOSED: requests flow; consecutive failures are counted.
 * OPEN: requests fail fast (503) without touching the struggling upstream.
 * HALF_OPEN: after `openMs`, exactly one probe request is let through; its
 * outcome closes the circuit again or re-opens it.
 *
 * State is kept per process. With several API instances each one learns
 * independently, which is acceptable: the goal is to protect the upstream
 * from a pile-up, not to coordinate a global switch.
 */
export class CircuitBreaker {
  private state: BreakerState = 'CLOSED';
  private failures = 0;
  private openedAt = 0;
  private probeInFlight = false;

  constructor(
    private readonly options: BreakerOptions,
    private readonly now: () => number = Date.now,
  ) {}

  get currentState(): BreakerState {
    return this.state;
  }

  tryAcquire(): { allowed: boolean; retryAfterMs: number } {
    if (this.state === 'OPEN') {
      const elapsed = this.now() - this.openedAt;
      if (elapsed < this.options.openMs) {
        return { allowed: false, retryAfterMs: this.options.openMs - elapsed };
      }
      this.state = 'HALF_OPEN';
    }
    if (this.state === 'HALF_OPEN') {
      if (this.probeInFlight) return { allowed: false, retryAfterMs: 1000 };
      this.probeInFlight = true;
    }
    return { allowed: true, retryAfterMs: 0 };
  }

  onSuccess(): void {
    this.state = 'CLOSED';
    this.failures = 0;
    this.probeInFlight = false;
  }

  /** The call ended without saying anything about the upstream. A probe slot is given back. */
  onAbandoned(): void {
    this.probeInFlight = false;
  }

  onFailure(): void {
    this.probeInFlight = false;
    this.failures += 1;
    if (this.state === 'HALF_OPEN' || this.failures >= this.options.failureThreshold) {
      this.state = 'OPEN';
      this.openedAt = this.now();
    }
  }
}

export class CircuitBreakerRegistry {
  private readonly breakers = new Map<string, CircuitBreaker>();

  constructor(
    private readonly options: BreakerOptions,
    private readonly now: () => number = Date.now,
  ) {}

  get(key: string): CircuitBreaker {
    let breaker = this.breakers.get(key);
    if (!breaker) {
      breaker = new CircuitBreaker(this.options, this.now);
      this.breakers.set(key, breaker);
    }
    return breaker;
  }
}
