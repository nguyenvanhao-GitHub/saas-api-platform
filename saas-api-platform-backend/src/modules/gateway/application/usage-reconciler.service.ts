import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { USAGE_SETTLE_MS } from '../../billing/domain/pricing.rules';

/**
 * Closes usage events whose outcome was never written, because the process stopped
 * or the database was unreachable between `UsageRecorder.prepare` and `complete`.
 * An open event blocks the invoice of its month, so one crash would block it for good.
 *
 * They become ABORTED, never DELIVERED: without proof of delivery the customer is not
 * charged. Each one is logged for review; the request itself is in `request_traces`.
 */
@Injectable()
export class UsageReconciler {
  private readonly logger = new Logger(UsageReconciler.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron('*/5 * * * *', { name: 'usage-reconcile' })
  async scheduled(): Promise<void> {
    try {
      await this.run();
    } catch (error) {
      this.logger.warn(`Usage reconciliation failed: ${(error as Error).message}`);
    }
  }

  /**
   * One pass. Returns how many events were settled. It needs no lock: the update only
   * matches events that are still PENDING, so instances running it together cannot
   * settle one twice or undo a `complete` that arrives first.
   */
  async run(now = new Date()): Promise<number> {
    const settled = await this.prisma.usageEvent.updateManyAndReturn({
      where: {
        state: 'PENDING',
        occurredAt: { lt: new Date(now.getTime() - USAGE_SETTLE_MS) },
      },
      data: { state: 'ABORTED' },
      select: { requestId: true },
    });
    if (settled.length) {
      const ids = settled.slice(0, 20).map((event) => event.requestId);
      this.logger.warn(
        `Not billed, delivery never confirmed: ${settled.length} call(s): ${ids.join(', ')}`,
      );
    }
    return settled.length;
  }
}
