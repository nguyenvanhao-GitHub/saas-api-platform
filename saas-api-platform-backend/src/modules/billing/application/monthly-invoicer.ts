import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { closedBillingPeriod } from '../domain/pricing.rules';
import { InvoicesService, NothingToInvoice } from './invoices.service';

const LOCK_KEY = 'lock:monthly-invoices';
/** Shorter than the hourly schedule, so a crashed run never blocks the next one. */
const LOCK_SECONDS = 50 * 60;
const DONE_SECONDS = 40 * 24 * 3600;

/**
 * Issues the invoices of the month that just ended, when INVOICING_ENABLED is on. It
 * tries again every hour until every organization is done, so usage that is still open
 * or a short outage only delays an invoice. Months before the last one are left alone.
 */
@Injectable()
export class MonthlyInvoicer {
  private readonly logger = new Logger(MonthlyInvoicer.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly invoices: InvoicesService,
    private readonly config: ConfigService,
  ) {}

  @Cron('20 * * * *', { name: 'monthly-invoices' })
  async scheduled(): Promise<void> {
    if (this.config.get('INVOICING_ENABLED') !== 'true') return;
    try {
      const { issued, failed } = await this.run();
      if (issued || failed) this.logger.log(`Monthly invoices: ${issued} issued, ${failed} open`);
    } catch (error) {
      this.logger.error(`Issuing the monthly invoices failed: ${(error as Error).message}`);
    }
  }

  async run(now = new Date()): Promise<{ issued: number; failed: number }> {
    const result = { issued: 0, failed: 0 };
    const period = closedBillingPeriod(now);
    const doneKey = `billing:invoiced:${period.start.toISOString().slice(0, 7)}`;
    if (await this.redis.get(doneKey)) return result;
    // With several API instances, only one issues invoices. Two would do no harm:
    // the database allows one invoice per organization and month.
    if (!(await this.redis.setIfAbsent(LOCK_KEY, String(now.getTime()), LOCK_SECONDS)))
      return result;
    try {
      const organizations = await this.prisma.organization.findMany({
        where: {
          isDeleted: false,
          subscriptions: {
            some: {
              isDeleted: false,
              createdAt: { lt: period.end },
              OR: [
                { status: 'ACTIVE' },
                { status: 'CANCELLED', cancelledAt: { gt: period.start } },
              ],
            },
          },
          // A cancelled invoice was withdrawn on purpose: a person decides what follows.
          invoices: { none: { periodStart: period.start } },
        },
        select: { id: true, ownerId: true },
      });
      for (const { id, ownerId } of organizations) {
        try {
          await this.invoices.issue({ orgId: id, userId: ownerId, email: 'system' }, period);
          result.issued += 1;
        } catch (error) {
          if (error instanceof NothingToInvoice) continue;
          result.failed += 1;
          this.logger.warn(`No invoice yet for organization ${id}: ${(error as Error).message}`);
        }
      }
      if (result.failed === 0) await this.redis.set(doneKey, now.toISOString(), DONE_SECONDS);
      return result;
    } finally {
      await this.redis.del(LOCK_KEY);
    }
  }
}
