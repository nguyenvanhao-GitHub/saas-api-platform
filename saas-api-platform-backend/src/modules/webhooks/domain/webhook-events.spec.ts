import { EVENT_LIST_PATTERN, subscribesTo } from './webhook-events';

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

  it('matches exact events and the wildcard', () => {
    expect(subscribesTo('invoice.paid', 'invoice.paid')).toBe(true);
    expect(subscribesTo('*', 'subscription.created')).toBe(true);
    expect(subscribesTo('invoice.paid', 'subscription.created')).toBe(false);
  });
});
