import { shouldNotify, usagePercent } from './usage-alert.rules';

const periodStart = new Date('2026-12-01T00:00:00Z');
const base = { quota: 1000, thresholdPercentage: 80, lastTriggeredAt: null, periodStart };

describe('usage alert rules', () => {
  it('stays quiet below the threshold', () => {
    expect(shouldNotify({ ...base, requestsUsed: 799 })).toBe(false);
  });

  it('fires at the threshold', () => {
    expect(shouldNotify({ ...base, requestsUsed: 800 })).toBe(true);
  });

  it('fires once per period', () => {
    const firedThisMonth = new Date('2026-12-05T10:00:00Z');
    expect(shouldNotify({ ...base, requestsUsed: 950, lastTriggeredAt: firedThisMonth })).toBe(
      false,
    );
  });

  it('fires again in a new period', () => {
    const firedLastMonth = new Date('2026-11-20T10:00:00Z');
    expect(shouldNotify({ ...base, requestsUsed: 900, lastTriggeredAt: firedLastMonth })).toBe(
      true,
    );
  });

  it('never fires without a quota (fixed plans only)', () => {
    expect(shouldNotify({ ...base, quota: 0, requestsUsed: 1_000_000 })).toBe(false);
  });

  it('reports the used share in whole percent', () => {
    expect(usagePercent(875, 1000)).toBe(87);
    expect(usagePercent(10, 0)).toBe(0);
  });
});
