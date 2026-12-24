import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { RedisService } from '../../../shared/redis/redis.service';
import { WebhooksService } from '../../webhooks/application/webhooks.service';
import { organizationBill } from '../../billing/application/period-bill';
import {
  currentBillingPeriod,
  INCLUDED_MONTHLY_REQUESTS,
} from '../../billing/domain/pricing.rules';
import { Period } from '../../billing/domain/period-billing';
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
    private readonly webhooks: WebhooksService,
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

    const period = currentBillingPeriod(now);
    const periodStart = period.start;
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
    /** Several members may watch the same threshold; the webhook event goes out once. */
    const published = new Set<string>();
    let fired = 0;

    for (const rule of rules) {
      let org = usage.get(rule.organizationId);
      if (!org) {
        org = await this.organizationUsage(rule.organizationId, period);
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
      const params = {
        percent,
        used: org.requests,
        quota: org.quota,
        threshold: rule.thresholdPercentage,
      };
      const event = `${rule.organizationId} ${rule.thresholdPercentage}`;
      await this.prisma.$transaction(async (db) => {
        await db.usageAlert.update({
          where: { id: rule.id },
          data: { isTriggered: true, lastTriggeredAt: now },
        });
        await db.notification.create({
          data: {
            userId: rule.userId,
            ...notificationContent('usage_alert', params),
            type: 'WARNING',
          },
        });
        if (!published.has(event)) {
          await this.webhooks.publish(rule.organizationId, 'usage.alert', params, db);
        }
      });
      published.add(event);
      this.realtime.emitNotification(rule.userId, {
        event: 'usage:alert',
        alertId: rule.id,
        percent,
      });
      fired += 1;
    }
    return fired;
  }

  /** Counts the calls exactly as the invoice of this month will. */
  private async organizationUsage(organizationId: string, period: Period) {
    const [meteredPlans, bill] = await Promise.all([
      this.prisma.subscription.count({
        where: {
          organizationId,
          status: 'ACTIVE',
          isDeleted: false,
          planType: { in: ['METERED', 'TIERED'] },
        },
      }),
      organizationBill(this.prisma, organizationId, period, 1),
    ]);
    return {
      requests: bill.billableRequests,
      quota: meteredPlans > 0 ? INCLUDED_MONTHLY_REQUESTS : 0,
    };
  }
}
