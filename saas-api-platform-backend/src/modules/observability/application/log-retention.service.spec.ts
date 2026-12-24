import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { LogRetention } from './log-retention.service';

function setup(execute = jest.fn().mockResolvedValue(0), settings: Record<string, number> = {}) {
  const prisma = { $executeRaw: execute } as unknown as PrismaService;
  const statements = () => execute.mock.calls.map(([sql]) => sql as Prisma.Sql);
  return { retention: new LogRetention(prisma, new ConfigService(settings)), execute, statements };
}

const NOW = new Date('2026-12-22T00:00:00Z');

describe('LogRetention', () => {
  afterEach(() => jest.restoreAllMocks());

  it('keeps logs for 30 days and notifications for 90', async () => {
    const { retention, statements } = setup();
    await retention.run(NOW);

    const dates = statements().map((sql) => [
      /FROM (\w+)/.exec(sql.sql)?.[1],
      sql.values.filter((value) => value instanceof Date).map((d) => (d as Date).toISOString()),
    ]);
    const month = '2026-11-22T00:00:00.000Z';
    expect(dates).toEqual([
      ['request_traces', [month]],
      ['webhook_delivery_logs', [month]],
      ['webhook_outbox', [month, month]],
      ['notifications', ['2026-09-23T00:00:00.000Z']],
    ]);
  });

  it('follows the configured number of days', async () => {
    const { retention, statements } = setup(undefined, {
      LOG_RETENTION_DAYS: 60,
      NOTIFICATION_RETENTION_DAYS: 365,
    });
    await retention.run(NOW);
    expect(statements()[0].values).toContainEqual(new Date('2026-10-23T00:00:00Z'));
    expect(statements()[3].values).toContainEqual(new Date('2025-12-22T00:00:00Z'));
  });

  it('deletes in batches until a table has no old rows left', async () => {
    const { retention, execute } = setup(
      jest.fn().mockResolvedValue(0).mockResolvedValueOnce(5000).mockResolvedValueOnce(12),
    );
    await expect(retention.run(NOW)).resolves.toMatchObject({
      request_traces: 5012,
      notifications: 0,
    });
    expect(execute).toHaveBeenCalledTimes(5);
  });

  it('survives a database failure and tries again the next night', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { retention } = setup(jest.fn().mockRejectedValue(new Error('db down')));
    await expect(retention.scheduled()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('db down'));
  });
});
