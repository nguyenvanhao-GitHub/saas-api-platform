import { randomUUID } from 'crypto';
import { NestExpressApplication } from '@nestjs/platform-express';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { createTestApp, resetDatabase } from './helpers';
import { closedPeriod, reviewPeriod } from '../src/operations/review-period';

describe('Closed month review', () => {
  let app: NestExpressApplication, db: PrismaService;
  beforeAll(async () => {
    ({ app, prisma: db } = await createTestApp());
  });
  afterAll(async () => {
    await app.close();
  });
  it('guards incomplete and invalid months and crosses a UTC year boundary', () => {
    const now = new Date('2025-01-01T00:00:00Z');
    expect(() => closedPeriod('2025-01', now)).toThrow('open');
    expect(() => closedPeriod('2024-13', now)).toThrow('Invalid');
    expect(closedPeriod('2024-12', now).end).toEqual(now);
  });
  it('counts completed 2xx in a half-open UTC month and reports incomplete history without writing', async () => {
    await resetDatabase(db);
    const at = new Date('2023-10-01T00:00:00Z');
    const user = await db.user.create({
      data: { email: 'period@example.test', fullName: 'Test', passwordHash: 'unused' },
    });
    const org = await db.organization.create({
      data: { name: 'Review', slug: 'review', ownerId: user.id },
    });
    const product = await db.apiProduct.create({
      data: {
        code: 'review',
        name: 'Review',
        planType: 'METERED',
        basePrice: 10,
        createdAt: at,
        updatedAt: at,
      },
    });
    const sub = await db.subscription.create({
      data: {
        organizationId: org.id,
        userId: user.id,
        productId: product.id,
        basePrice: 10,
        planType: 'METERED',
        rateLimitPerMinute: 60,
        createdAt: at,
        updatedAt: at,
      },
    });
    const start = new Date('2024-02-01T00:00:00Z'),
      end = new Date('2024-03-01T00:00:00Z');
    const event = {
      organizationId: org.id,
      upstreamApiId: randomUUID(),
      httpStatus: 200,
      cached: false,
      state: 'DELIVERED',
      occurredAt: start,
    };
    await db.usageEvent.createMany({
      data: [
        ...Array.from({ length: 1000 }, (_, n) => ({ ...event, requestId: 'batch-' + n })),
        { ...event, requestId: 'leap', cached: true, occurredAt: new Date(end.getTime() - 1) },
        { ...event, requestId: 'next', occurredAt: end },
        { ...event, requestId: 'other', organizationId: randomUUID() },
        { ...event, requestId: 'aborted', state: 'ABORTED' },
      ],
    });
    const run = () => reviewPeriod(db, org.id, '2024-02', 25450);
    const first = await run();
    expect(first).toMatchObject({
      state: 'PREVIEW',
      requests: 1001,
      aborted: 1,
      cached: 1,
      estimate: { usd: '11.01', vnd: '280205' },
    });
    expect(await run()).toEqual(first);
    expect(await db.invoice.count()).toBe(0);
    const invoice = await db.invoice.create({
      data: {
        invoiceNumber: 'locked',
        organizationId: org.id,
        userId: user.id,
        periodStart: start,
        periodEnd: end,
        amount: 11.01,
        amountVnd: 280205,
        breakdown: { requests: 1001 },
      },
    });
    expect((await run()).state).toBe('PREVIEW');
    await db.usageEvent.create({ data: { ...event, requestId: 'late', state: 'PENDING' } });
    expect((await run()).reasons).toContain('UNRESOLVED_DELIVERY');
    await db.usageEvent.update({ where: { requestId: 'late' }, data: { state: 'DELIVERED' } });
    expect((await run()).reasons).toContain('USAGE_CHANGED');
    await db.usageEvent.update({ where: { requestId: 'late' }, data: { state: 'ABORTED' } });

    // The catalogue changes later: the month keeps the price the plan was bought at.
    await db.apiProduct.update({ where: { id: product.id }, data: { basePrice: 89 } });
    expect(await run()).toMatchObject({ state: 'PREVIEW', estimate: { usd: '11.01' } });
    // So does cancelling after the month. Cancelling within it leaves half of the 29 days.
    const cancel = (cancelledAt: Date) =>
      db.subscription.update({
        where: { id: sub.id },
        data: { status: 'CANCELLED', cancelledAt },
      });
    await cancel(new Date('2024-03-05T00:00:00Z'));
    expect((await run()).state).toBe('PREVIEW');
    await cancel(new Date('2024-02-15T12:00:00Z'));
    expect(await run()).toMatchObject({ state: 'REVIEW', reasons: ['AMOUNT_CHANGED'] });
    expect(await db.invoice.findUnique({ where: { id: invoice.id } })).toEqual(invoice);
    expect(await db.paymentTransaction.count()).toBe(0);
    await db.invoice.delete({ where: { id: invoice.id } });
  });
});
