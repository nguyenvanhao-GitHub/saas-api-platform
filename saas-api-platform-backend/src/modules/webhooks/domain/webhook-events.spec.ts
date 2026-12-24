import {
  EVENT_LIST_PATTERN,
  MAX_ATTEMPTS,
  normalizeEvents,
  retryDelay,
  subscribesTo,
} from './webhook-events';

describe('webhook events', () => {
  it.each(['*', 'invoice.paid', 'invoice.paid,subscription.created'])('accepts %s', (value) => {
    expect(EVENT_LIST_PATTERN.test(value)).toBe(true);
  });

  it.each(['', 'ticket.sla_breached', 'invoice.paid,', 'invoice.paid,*', 'invoiceXpaid'])(
    'rejects %s',
    (value) => {
      expect(EVENT_LIST_PATTERN.test(value)).toBe(false);
    },
  );

  it('accepts the spaces and repetitions people type', () => {
    expect(normalizeEvents(' invoice.paid , subscription.created,invoice.paid')).toBe(
      'invoice.paid,subscription.created',
    );
  });

  it('keeps trying for most of a day, less and less often, and then stops', () => {
    const delays = Array.from({ length: MAX_ATTEMPTS }, (_, n) => retryDelay(n + 1));
    expect(delays.pop()).toBeNull();
    expect(delays).toEqual([...delays].sort((a, b) => a! - b!));
    const hours = delays.reduce((sum: number, delay) => sum + delay!, 0) / 3600_000;
    expect(hours).toBeGreaterThan(12);
    expect(hours).toBeLessThan(24);
  });

  it('matches exact events and the wildcard', () => {
    expect(subscribesTo('invoice.paid', 'invoice.paid')).toBe(true);
    expect(subscribesTo('*', 'subscription.created')).toBe(true);
    expect(subscribesTo('invoice.paid', 'subscription.created')).toBe(false);
  });
});
