import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { billingPeriodStart, csvCell, InvoicesService } from './invoices.service';

const owner = {
  userId: 'u-1',
  orgId: 'org-1',
  email: 'owner@test',
  role: 'USER',
  orgRole: 'OWNER',
} as AuthUser;

function plan(planType: string, basePrice: number, createdAt: string) {
  return {
    id: `sub-${planType}`,
    createdAt: new Date(createdAt),
    product: { planType, basePrice: new Prisma.Decimal(basePrice) },
  };
}

function setup(subscriptions: ReturnType<typeof plan>[], requests: number) {
  const prisma = {
    subscription: { findMany: jest.fn().mockResolvedValue(subscriptions) },
    requestTrace: { count: jest.fn().mockResolvedValue(requests) },
    invoice: {
      create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: 'inv-1', ...data }),
      ),
      update: jest.fn().mockResolvedValue({}),
      findFirst: jest.fn().mockResolvedValue(null),
    },
    notification: { create: jest.fn().mockResolvedValue({}) },
  };
  return { service: new InvoicesService(prisma as unknown as PrismaService), prisma };
}

describe('InvoicesService', () => {
  it("bills the organization's plans and this month's gateway traffic, VAT included", async () => {
    const { service, prisma } = setup(
      [plan('FIXED', 29, '2026-11-01'), plan('METERED', 49, '2026-11-02')],
      3_000,
    );
    const invoice = await service.generateFromUsage(owner);

    // 29 + 49 + (3,000 - 1,000 free) x $0.005 = 88; + 10% VAT = 96.80
    expect(invoice).toMatchObject({ organizationId: 'org-1', userId: 'u-1', amount: 96.8 });
    expect(prisma.requestTrace.count).toHaveBeenCalledWith({
      where: { organizationId: 'org-1', timestamp: { gte: billingPeriodStart() } },
    });
  });

  it('charges usage once, on the first metered or tiered plan', async () => {
    const { service } = setup(
      [plan('METERED', 0, '2026-11-01'), plan('METERED', 0, '2026-11-02')],
      2_000,
    );
    const invoice = await service.generateFromUsage(owner);
    // (2,000 - 1,000) x $0.005 = 5, once; + VAT = 5.50
    expect(invoice.amount).toBe(5.5);
  });

  it('refuses to issue an empty invoice', async () => {
    const { service } = setup([plan('METERED', 0, '2026-11-01')], 500);
    await expect(service.generateFromUsage(owner)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('starts the billing period on the first day of the month (UTC)', () => {
    expect(billingPeriodStart(new Date('2026-12-17T10:00:00Z')).toISOString()).toBe(
      '2026-12-01T00:00:00.000Z',
    );
  });

  it("does not render another organization's invoice", async () => {
    const { service } = setup([], 0);
    await expect(service.renderPdf(owner, 'inv-x')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('neutralises spreadsheet formulas in CSV cells', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('INV-1')).toBe('"INV-1"');
  });
});
