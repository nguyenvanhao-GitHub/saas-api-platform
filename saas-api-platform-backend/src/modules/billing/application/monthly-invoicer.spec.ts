import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { InvoicesService, NothingToInvoice } from './invoices.service';
import { MonthlyInvoicer } from './monthly-invoicer';

const NOW = new Date('2026-12-01T00:20:00Z');
const NOVEMBER = { start: new Date('2026-11-01'), end: new Date('2026-12-01') };

function setup(enabled = 'true') {
  const store = new Map<string, string>();
  const redis = {
    get: jest.fn((key: string) => Promise.resolve(store.get(key) ?? null)),
    set: jest.fn((key: string, value: string) => Promise.resolve(void store.set(key, value))),
    setIfAbsent: jest.fn((key: string, value: string) =>
      Promise.resolve(store.has(key) ? false : !!store.set(key, value)),
    ),
    del: jest.fn((key: string) => Promise.resolve(void store.delete(key))),
  };
  const prisma = {
    organization: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'org-1', ownerId: 'u-1' },
        { id: 'org-2', ownerId: 'u-2' },
      ]),
    },
  };
  const invoices = { issue: jest.fn().mockResolvedValue({}) };
  const job = new MonthlyInvoicer(
    prisma as unknown as PrismaService,
    redis as unknown as RedisService,
    invoices as unknown as InvoicesService,
    { get: () => enabled } as unknown as ConfigService,
  );
  return { job, prisma, invoices, store };
}

describe('MonthlyInvoicer', () => {
  it('invoices every organization for the month that just ended, once', async () => {
    const { job, prisma, invoices } = setup();
    await expect(job.run(NOW)).resolves.toEqual({ issued: 2, failed: 0 });
    expect(invoices.issue).toHaveBeenCalledWith(
      { orgId: 'org-1', userId: 'u-1', email: 'system' },
      NOVEMBER,
    );
    // The month is done: later runs do not even look.
    await expect(job.run(NOW)).resolves.toEqual({ issued: 0, failed: 0 });
    expect(prisma.organization.findMany).toHaveBeenCalledTimes(1);
  });

  it('goes on after a failure and tries again an hour later', async () => {
    const { job, invoices } = setup();
    invoices.issue.mockRejectedValueOnce(new BadRequestException('usage still open'));
    await expect(job.run(NOW)).resolves.toEqual({ issued: 1, failed: 1 });
    await expect(job.run(NOW)).resolves.toEqual({ issued: 2, failed: 0 });
  });

  it('does not wait for an organization with nothing to pay', async () => {
    const { job, invoices, store } = setup();
    invoices.issue.mockRejectedValueOnce(new NothingToInvoice());
    await expect(job.run(NOW)).resolves.toEqual({ issued: 1, failed: 0 });
    expect(store.has('billing:invoiced:2026-11')).toBe(true);
  });

  it('leaves the work to the instance that holds the lock', async () => {
    const { job, invoices, store } = setup();
    store.set('lock:monthly-invoices', 'other');
    await expect(job.run(NOW)).resolves.toEqual({ issued: 0, failed: 0 });
    expect(invoices.issue).not.toHaveBeenCalled();
  });

  it('runs on its own only where it was switched on', async () => {
    const off = setup('false');
    await off.job.scheduled();
    expect(off.prisma.organization.findMany).not.toHaveBeenCalled();
    const on = setup('true');
    await on.job.scheduled();
    expect(on.prisma.organization.findMany).toHaveBeenCalled();
  });
});
