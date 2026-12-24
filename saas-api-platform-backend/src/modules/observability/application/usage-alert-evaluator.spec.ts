import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { RedisService } from '../../../shared/redis/redis.service';
import { WebhooksService } from '../../webhooks/application/webhooks.service';
import { UsageAlertEvaluator } from './usage-alert-evaluator';

const NOW = new Date('2026-12-17T10:00:00Z');

interface Rule {
  id: string;
  organizationId: string;
  userId: string;
  thresholdPercentage: number;
  isTriggered: boolean;
  lastTriggeredAt: Date | null;
  isDeleted: boolean;
}

function setup(options: {
  rules: Rule[];
  requests: number;
  meteredPlans?: number;
  locked?: boolean;
}) {
  const rules = options.rules.map((r) => ({ ...r }));
  const notifications: Array<{ userId: string; title: string }> = [];
  const prisma = {
    usageAlert: {
      updateMany: jest.fn(({ where }: { where: { lastTriggeredAt: { lt: Date } } }) => {
        for (const r of rules) {
          if (r.isTriggered && r.lastTriggeredAt && r.lastTriggeredAt < where.lastTriggeredAt.lt) {
            r.isTriggered = false;
          }
        }
        return Promise.resolve({});
      }),
      findMany: jest.fn(
        ({ where }: { where: { OR: [unknown, { lastTriggeredAt: { lt: Date } }] } }) =>
          Promise.resolve(
            rules.filter(
              (r) =>
                !r.isDeleted &&
                (!r.lastTriggeredAt || r.lastTriggeredAt < where.OR[1].lastTriggeredAt.lt),
            ),
          ),
      ),
      update: jest.fn(({ where, data }: { where: { id: string }; data: Partial<Rule> }) => {
        Object.assign(
          rules.find((r) => r.id === where.id)!,
          data,
        );
        return Promise.resolve({});
      }),
    },
    notification: {
      create: jest.fn(({ data }: { data: { userId: string; title: string } }) => {
        notifications.push(data);
        return Promise.resolve({});
      }),
    },
    subscription: {
      count: jest.fn().mockResolvedValue(options.meteredPlans ?? 1),
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'sub-1',
          planType: options.meteredPlans === 0 ? 'FIXED' : 'METERED',
          basePrice: '49',
          couponCode: null,
          createdAt: new Date('2026-10-01'),
          cancelledAt: null,
          product: { name: 'Plan' },
        },
      ]),
    },
    $queryRaw: jest.fn().mockResolvedValue([{ span: 1, calls: options.requests }]),
    $transaction: (work: (db: unknown) => unknown): unknown => work(prisma),
  };
  let held = options.locked ?? false;
  const redis = {
    setIfAbsent: jest.fn(() => {
      if (held) return Promise.resolve(false);
      held = true;
      return Promise.resolve(true);
    }),
    release: () => (held = false),
  };
  const realtime = { emitNotification: jest.fn() };
  const webhooks = { publish: jest.fn().mockResolvedValue(1) };
  const evaluator = new UsageAlertEvaluator(
    prisma as unknown as PrismaService,
    redis as unknown as RedisService,
    realtime as unknown as RealtimeGateway,
    webhooks as unknown as WebhooksService,
  );
  return { evaluator, prisma, redis, realtime, webhooks, rules, notifications };
}

const rule = (overrides: Partial<Rule> = {}): Rule => ({
  id: 'a-1',
  organizationId: 'org-1',
  userId: 'u-1',
  thresholdPercentage: 80,
  isTriggered: false,
  lastTriggeredAt: null,
  isDeleted: false,
  ...overrides,
});

describe('UsageAlertEvaluator', () => {
  it('notifies once when the organization crosses the threshold', async () => {
    const { evaluator, redis, notifications, realtime, rules } = setup({
      rules: [rule()],
      requests: 850,
    });
    await expect(evaluator.run(NOW)).resolves.toBe(1);
    expect(notifications).toEqual([
      expect.objectContaining({ userId: 'u-1', title: 'Đã dùng 85% hạn mức tháng' }),
    ]);
    expect(realtime.emitNotification).toHaveBeenCalledWith(
      'u-1',
      expect.objectContaining({ event: 'usage:alert', percent: 85 }),
    );
    expect(rules[0]).toMatchObject({ isTriggered: true, lastTriggeredAt: NOW });

    // Five minutes later, still over the threshold: no second notice this month.
    redis.release();
    await expect(evaluator.run(new Date(NOW.getTime() + 300_000))).resolves.toBe(0);
    expect(notifications).toHaveLength(1);
  });

  it('stays quiet below the threshold', async () => {
    const { evaluator, notifications } = setup({ rules: [rule()], requests: 500 });
    await expect(evaluator.run(NOW)).resolves.toBe(0);
    expect(notifications).toHaveLength(0);
  });

  it('has nothing to warn about for an organization on fixed plans only', async () => {
    const { evaluator } = setup({ rules: [rule()], requests: 50_000, meteredPlans: 0 });
    await expect(evaluator.run(NOW)).resolves.toBe(0);
  });

  it('re-arms a rule that fired last month', async () => {
    const lastMonth = new Date('2026-11-25T08:00:00Z');
    const { evaluator, rules } = setup({
      rules: [rule({ isTriggered: true, lastTriggeredAt: lastMonth })],
      requests: 900,
    });
    await expect(evaluator.run(NOW)).resolves.toBe(1);
    expect(rules[0].lastTriggeredAt).toEqual(NOW);
  });

  it('counts usage once per organization for several rules', async () => {
    const { evaluator, prisma, webhooks } = setup({
      rules: [
        rule(),
        rule({ id: 'a-2', thresholdPercentage: 50, userId: 'u-2' }),
        rule({ id: 'a-3', userId: 'u-3' }),
      ],
      requests: 900,
    });
    await expect(evaluator.run(NOW)).resolves.toBe(3);
    // One event per threshold, however many members watch it.
    expect(webhooks.publish.mock.calls.map(([, event, data]) => [event, data.threshold])).toEqual([
      ['usage.alert', 80],
      ['usage.alert', 50],
    ]);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('does nothing when another instance holds the lock', async () => {
    const { evaluator, prisma } = setup({ rules: [rule()], requests: 900, locked: true });
    await expect(evaluator.run(NOW)).resolves.toBe(0);
    expect(prisma.usageAlert.findMany).not.toHaveBeenCalled();
  });
});
