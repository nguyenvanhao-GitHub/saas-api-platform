/**
 * When a usage alert should fire. Pure: the evaluator supplies the numbers.
 *
 * An alert watches the share of the organization's monthly included requests
 * already used, and fires at most once per billing period.
 */
export interface UsageAlertCheck {
  requestsUsed: number;
  /** Requests included in the period; 0 when the plans include no quota. */
  quota: number;
  thresholdPercentage: number;
  lastTriggeredAt: Date | null;
  periodStart: Date;
}

export function usagePercent(requestsUsed: number, quota: number): number {
  return quota > 0 ? Math.floor((requestsUsed * 100) / quota) : 0;
}

export function shouldNotify(check: UsageAlertCheck): boolean {
  if (check.quota <= 0) return false;
  const alreadyThisPeriod =
    check.lastTriggeredAt !== null && check.lastTriggeredAt >= check.periodStart;
  return !alreadyThisPeriod && check.requestsUsed * 100 >= check.quota * check.thresholdPercentage;
}
