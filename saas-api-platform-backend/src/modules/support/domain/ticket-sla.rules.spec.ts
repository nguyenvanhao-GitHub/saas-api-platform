import { TicketSlaRules } from './ticket-sla.rules';

describe('TicketSlaRules (Domain)', () => {
  it('computes strict SLA deadlines by priority', () => {
    const base = new Date('2026-12-14T08:00:00.000Z');
    const urgent = TicketSlaRules.computeDeadlines('URGENT', base);
    expect(urgent.slaResponseDueAt.toISOString()).toBe('2026-12-14T08:15:00.000Z');
    expect(urgent.slaResolutionDueAt.toISOString()).toBe('2026-12-14T10:00:00.000Z');

    const low = TicketSlaRules.computeDeadlines('LOW', base);
    expect(low.slaResolutionDueAt.toISOString()).toBe('2026-12-15T08:00:00.000Z');
  });

  it('enforces valid ticket workflow transitions', () => {
    expect(TicketSlaRules.canTransition('OPEN', 'IN_PROGRESS')).toBe(true);
    expect(TicketSlaRules.canTransition('CLOSED', 'OPEN')).toBe(true);
    expect(TicketSlaRules.canTransition('CLOSED', 'RESOLVED')).toBe(false);
    expect(TicketSlaRules.canTransition('RESOLVED', 'WAITING_CUSTOMER')).toBe(false);
  });

  it('detects response and resolution SLA breaches accurately', () => {
    const base = new Date('2026-12-14T08:00:00.000Z');
    const deadlines = TicketSlaRules.computeDeadlines('URGENT', base);

    const onTime = TicketSlaRules.evaluateSlaBreach(
      {
        status: 'OPEN',
        ...deadlines,
        firstRespondedAt: null,
        resolvedAt: null,
        waitingSince: null,
      },
      new Date('2026-12-14T08:10:00.000Z'),
    );
    expect(onTime).toEqual({ breached: false, reason: 'NONE' });

    const missedResponse = TicketSlaRules.evaluateSlaBreach(
      {
        status: 'OPEN',
        ...deadlines,
        firstRespondedAt: null,
        resolvedAt: null,
        waitingSince: null,
      },
      new Date('2026-12-14T08:20:00.000Z'),
    );
    expect(missedResponse).toEqual({ breached: true, reason: 'RESPONSE_SLA' });

    const missedResolution = TicketSlaRules.evaluateSlaBreach(
      {
        status: 'IN_PROGRESS',
        ...deadlines,
        firstRespondedAt: new Date('2026-12-14T08:05:00.000Z'),
        resolvedAt: null,
        waitingSince: null,
      },
      new Date('2026-12-14T10:30:00.000Z'),
    );
    expect(missedResolution).toEqual({
      breached: true,
      reason: 'RESOLUTION_SLA',
    });
  });

  it('flags a first response that came after the response deadline', () => {
    const createdAt = new Date('2026-12-01T08:00:00Z');
    const deadlines = TicketSlaRules.computeDeadlines('URGENT', createdAt);
    const answeredLate = new Date(createdAt.getTime() + 20 * 60_000);
    expect(
      TicketSlaRules.evaluateSlaBreach(
        {
          status: 'IN_PROGRESS',
          ...deadlines,
          firstRespondedAt: answeredLate,
          resolvedAt: null,
          waitingSince: null,
        },
        answeredLate,
      ),
    ).toEqual({ breached: true, reason: 'RESPONSE_SLA' });
  });
});
