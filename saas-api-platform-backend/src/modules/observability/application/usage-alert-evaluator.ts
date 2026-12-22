import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { RedisService } from '../../../shared/redis/redis.service';
import { billingPeriodStart, INCLUDED_MONTHLY_REQUESTS } from '../../billing/domain/pricing.rules';
import { shouldNotify, usagePercent } from '../domain/usage-alert.rules';
import { notificationContent } from '../../../shared/i18n/notifications';

const LOCK_KEY = 'lock:usage-alerts';
/** Shorter than the 5-minute schedule, so a crashed run never blocks the next one. */
const LOCK_SECONDS = 240;

/**
 * Checks usage alert rules every five minutes. The quota is the monthly
 * allowance of the organization's metered or tiered plan; organizations on
 * fixed plans only have no quota to warn about.
 */
@Injectable()
export class UsageAlertEvaluator {
  private readonly logger = new Logger(UsageAlertEvaluator.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly realtime: RealtimeGateway,
  ) {}

  @Cron('*/5 * * * *', { name: 'usage-alerts' })
  async scheduled(): Promise<void> {
    try {
      const fired = await this.run();
      if (fired > 0) this.logger.log(`Usage alerts fired: ${fired}`);
    } catch (error) {
      this.logger.warn(`Usage alert check failed: ${(error as Error).message}`);
    }
  }

  /** One pass over every rule. Returns how many alerts fired. */
  async run(now = new Date()): Promise<number> {
    // With several API instances, only one evaluates per tick.
    if (!(await this.redis.setIfAbsent(LOCK_KEY, String(now.getTime()), LOCK_SECONDS))) return 0;

    const periodStart = billingPeriodStart(now);
    // A new period re-arms rules that fired last month.
    await this.prisma.usageAlert.updateMany({
      where: { isTriggered: true, lastTriggeredAt: { lt: periodStart } },
      data: { isTriggered: false },
    });

    const rules = await this.prisma.usageAlert.findMany({
      where: {
        isDeleted: false,
        OR: [{ lastTriggeredAt: null }, { lastTriggeredAt: { lt: periodStart } }],
      },
    });
    const usage = new Map<string, { requests: number; quota: number }>();
    let fired = 0;

    for (const rule of rules) {
      let org = usage.get(rule.organizationId);
      if (!org) {
        org = await this.organizationUsage(rule.organizationId, periodStart);
        usage.set(rule.organizationId, org);
      }
      const check = {
        requestsUsed: org.requests,
        quota: org.quota,
        thresholdPercentage: rule.thresholdPercentage,
        lastTriggeredAt: rule.lastTriggeredAt,
        periodStart,
      };
      if (!shouldNotify(check)) continue;

      const percent = usagePercent(org.requests, org.quota);
      await this.prisma.$transaction([
        this.prisma.usageAlert.update({
          where: { id: rule.id },
          data: { isTriggered: true, lastTriggeredAt: now },
        }),
        this.prisma.notification.create({
          data: {
            userId: rule.userId,
            ...notificationContent('usage_alert', {
              percent,
              used: org.requests,
              quota: org.quota,
              threshold: rule.thresholdPercentage,
            }),
            type: 'WARNING',
          },
        }),
      ]);
      this.realtime.emitNotification(rule.userId, {
        event: 'usage:alert',
        alertId: rule.id,
        percent,
      });
      fired += 1;
    }
    return fired;
  }

  private async organizationUsage(organizationId: string, periodStart: Date) {
    const [meteredPlans, requests] = await Promise.all([
      this.prisma.subscription.count({
        where: {
          organizationId,
          status: 'ACTIVE',
          isDeleted: false,
          product: { planType: { in: ['METERED', 'TIERED'] } },
        },
      }),
      this.prisma.usageEvent.count({
        where: { organizationId, state: 'DELIVERED', occurredAt: { gte: periodStart } },
      }),
    ]);
    return { requests, quota: meteredPlans > 0 ? INCLUDED_MONTHLY_REQUESTS : 0 };
  }
}
