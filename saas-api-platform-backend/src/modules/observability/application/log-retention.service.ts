import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';

/** Rows deleted by one statement: small enough never to hold up the gateway. */
const BATCH_SIZE = 5_000;
const DAY_MS = 24 * 3600_000;

/**
 * Deletes logs once they are older than the retention period, every night; without it
 * they grow until the disk is full. Never touched: `usage_events` and invoices (the
 * proof of what was billed), `audit_logs` (append-only) and webhooks still to be sent.
 */
@Injectable()
export class LogRetention {
  private readonly logger = new Logger(LogRetention.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  @Cron('17 3 * * *', { name: 'log-retention', timeZone: 'Asia/Ho_Chi_Minh' })
  async scheduled(): Promise<void> {
    try {
      const removed = await this.run();
      const summary = Object.entries(removed)
        .filter(([, rows]) => rows > 0)
        .map(([table, rows]) => `${table} ${rows}`);
      if (summary.length) this.logger.log(`Old rows deleted: ${summary.join(', ')}`);
    } catch (error) {
      this.logger.warn(`Deleting old logs failed: ${(error as Error).message}`);
    }
  }

  /**
   * One pass. Returns how many rows each table lost. It needs no lock: instances
   * running it together skip the rows another one is deleting.
   */
  async run(now = new Date()): Promise<Record<string, number>> {
    const logs = this.cutoff(now, 'LOG_RETENTION_DAYS', 30);
    const notifications = this.cutoff(now, 'NOTIFICATION_RETENTION_DAYS', 90);
    return {
      request_traces: await this.purge(
        Prisma.sql`request_traces`,
        Prisma.sql`"timestamp" < ${logs}`,
      ),
      webhook_delivery_logs: await this.purge(
        Prisma.sql`webhook_delivery_logs`,
        Prisma.sql`created_at < ${logs}`,
      ),
      // Delivered, or given up after five attempts and not replayed since.
      webhook_outbox: await this.purge(
        Prisma.sql`webhook_outbox`,
        Prisma.sql`"sentAt" < ${logs} OR ("sentAt" IS NULL AND attempts >= 5 AND "nextAttempt" < ${logs})`,
      ),
      notifications: await this.purge(
        Prisma.sql`notifications`,
        Prisma.sql`created_at < ${notifications}`,
      ),
    };
  }

  private cutoff(now: Date, setting: string, fallback: number): Date {
    return new Date(now.getTime() - Number(this.config.get(setting, fallback)) * DAY_MS);
  }

  private async purge(table: Prisma.Sql, expired: Prisma.Sql): Promise<number> {
    let total = 0;
    for (;;) {
      const deleted = await this.prisma.$executeRaw(Prisma.sql`
        DELETE FROM ${table} WHERE id IN (
          SELECT id FROM ${table} WHERE ${expired} LIMIT ${BATCH_SIZE} FOR UPDATE SKIP LOCKED
        )`);
      total += deleted;
      if (deleted < BATCH_SIZE) return total;
    }
  }
}
