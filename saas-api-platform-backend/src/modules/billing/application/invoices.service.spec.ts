import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { inflateSync } from 'zlib';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PaginationQueryDto } from '../../../shared/http/pagination.dto';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { closedBillingPeriod } from '../domain/pricing.rules';
import { billingPeriodStart, csvCell, InvoicesService } from './invoices.service';

const owner = {
  userId: 'u-1',
  orgId: 'org-1',
  email: 'owner@test',
  role: 'USER',
  orgRole: 'OWNER',
} as AuthUser;

function plan(planType: string, basePrice: number, createdAt: string, coupon = {}) {
  return {
    id: `sub-${planType}`,
    createdAt: new Date(createdAt),
    couponCode: null,
    couponDiscountType: null,
    couponDiscountValue: null,
    ...coupon,
    product: { planType, basePrice: new Prisma.Decimal(basePrice) },
  };
}

function setup(subscriptions: ReturnType<typeof plan>[], requests: number) {
  let invoice: Record<string, unknown> = {};
  const prisma = {
    $transaction: (work: (db: unknown) => unknown) => work(prisma),
    subscription: { findMany: jest.fn().mockResolvedValue(subscriptions) },
    usageEvent: { count: jest.fn().mockResolvedValueOnce(0).mockResolvedValue(requests) },
    invoice: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve((invoice = { id: 'inv-1', ...data, amount: Number(data.amount) })),
      ),
      update: jest.fn(async () => invoice),
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([{ id: 'inv-9' }]),
      count: jest.fn().mockResolvedValue(21),
    },
    notification: { create: jest.fn().mockResolvedValue({}) },
  };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const realtime = { emitNotification: jest.fn() };
  const service = new InvoicesService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
    realtime as unknown as RealtimeGateway,
  );
  return { service, prisma, audit, realtime };
}

/** Text of every compressed stream in a PDF. */
function pdfStreams(pdf: Buffer): string[] {
  const parts = pdf.toString('latin1').matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g);
  return Array.from(parts, ([, data]) => {
    try {
      return inflateSync(Buffer.from(data, 'latin1')).toString('latin1');
    } catch {
      return '';
    }
  });
}

describe('InvoicesService', () => {
  it("bills the organization's plans and last month's gateway traffic, VAT included", async () => {
    const { service, prisma } = setup(
      [plan('FIXED', 29, '2026-11-01'), plan('METERED', 49, '2026-11-02')],
      3_000,
    );
    const period = closedBillingPeriod();
    const invoice = await service.generateFromUsage(owner);

    // 29 + 49 + (3,000 - 1,000 free) x $0.005 = 88; + 10% VAT = 96.80
    expect(invoice).toMatchObject({ organizationId: 'org-1', userId: 'u-1', amount: 96.8 });
    expect(prisma.usageEvent.count).toHaveBeenCalledWith({
      where: {
        organizationId: 'org-1',
        state: 'DELIVERED',
        occurredAt: { gte: period.start, lt: period.end },
      },
    });
    expect(prisma.invoice.create.mock.calls[0][0].data).toMatchObject({
      periodStart: period.start,
      periodEnd: period.end,
    });
    // The running month stays open: its calls go on the next invoice.
    expect(period.end.getTime()).toBeLessThanOrEqual(billingPeriodStart().getTime());
  });

  it('tells the console that a notification is waiting once the invoice is saved', async () => {
    const { service, realtime } = setup([plan('FIXED', 29, '2026-11-01')], 0);
    await service.generateFromUsage(owner);
    expect(realtime.emitNotification).toHaveBeenCalledWith('u-1', { event: 'invoice:issued' });

    const failed = setup([], 0);
    await expect(failed.service.generateFromUsage(owner)).rejects.toThrow(BadRequestException);
    expect(failed.realtime.emitNotification).not.toHaveBeenCalled();
  });

  it("reads one page of the organization's invoices", async () => {
    const { service, prisma } = setup([], 0);
    const query = Object.assign(new PaginationQueryDto(), { page: 2, size: 10 });
    await expect(service.mine(owner, query)).resolves.toMatchObject({
      content: [{ id: 'inv-9' }],
      totalElements: 21,
      totalPages: 3,
    });
    expect(prisma.invoice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-1', isDeleted: false },
        skip: 20,
        take: 10,
      }),
    );
  });

  it('charges only plans held when the month closed', async () => {
    const { service, prisma } = setup([plan('FIXED', 29, '2026-11-01')], 0);
    const { end } = closedBillingPeriod();
    await service.generateFromUsage(owner);
    expect(prisma.subscription.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org-1',
          isDeleted: false,
          createdAt: { lt: end },
          OR: [{ status: 'ACTIVE' }, { status: 'CANCELLED', cancelledAt: { gte: end } }],
        },
      }),
    );
  });

  it("takes each plan's own coupon off its line, before VAT", async () => {
    const half = {
      couponCode: 'WELCOME50',
      couponDiscountType: 'PERCENTAGE',
      couponDiscountValue: new Prisma.Decimal(50),
    };
    const { service, prisma } = setup(
      [plan('FIXED', 29, '2026-11-01'), plan('METERED', 49, '2026-11-02', half)],
      3_000,
    );
    const invoice = await service.generateFromUsage(owner);

    // 29 in full, and half of 49 + (3,000 - 1,000 free) x $0.005 = 59; + 10% VAT.
    expect(invoice.amount).toBe(64.35);
    expect(prisma.invoice.create.mock.calls[0][0].data.breakdown).toMatchObject({
      items: [
        { subtotal: 29, discount: 0, couponCode: null },
        { subtotal: 59, discount: 29.5, couponCode: 'WELCOME50' },
      ],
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

  it('does not issue invoices while a delivery is unresolved', async () => {
    const { service, prisma } = setup([plan('METERED', 5, '2026-11-01')], 1001);
    prisma.usageEvent.count.mockReset().mockResolvedValueOnce(1);
    await expect(service.generateFromUsage(owner)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.invoice.create).not.toHaveBeenCalled();
  });

  it('preserves the original snapshot on repeated requests', async () => {
    const { service, prisma } = setup([plan('TIERED', 5, '2026-11-01')], 9999);
    const first = await service.generateFromUsage(owner);
    expect(Number(first.amount)).toBe(55);
    expect(Number(first.amountVnd)).toBe(1399750);
    prisma.invoice.findUnique.mockResolvedValueOnce(first);
    const again = await service.generateFromUsage(owner);
    expect(again).toEqual(first);
    expect(prisma.invoice.create).toHaveBeenCalledTimes(1);
    expect(prisma.subscription.findMany).toHaveBeenCalledTimes(1);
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

  it.each([
    ['mid-month', '2026-12-22T10:00:00Z', '2026-11-01', '2026-12-01'],
    ['across a new year', '2027-01-02T00:00:00Z', '2026-12-01', '2027-01-01'],
    // Calls started just before midnight can still be open: wait until they are settled.
    ['14 minutes into a month', '2026-12-01T00:14:59Z', '2026-10-01', '2026-11-01'],
    ['15 minutes into a month', '2026-12-01T00:15:00Z', '2026-11-01', '2026-12-01'],
  ])('picks the last closed month %s', (_, now, start, end) => {
    expect(closedBillingPeriod(new Date(now))).toEqual({
      start: new Date(start),
      end: new Date(end),
    });
  });

  it("does not render another organization's invoice", async () => {
    const { service } = setup([], 0);
    await expect(service.renderPdf(owner, 'inv-x')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('prints Vietnamese names on the PDF', async () => {
    const { service, prisma } = setup([], 0);
    prisma.invoice.findFirst.mockResolvedValue({
      invoiceNumber: 'INV-1',
      organizationId: owner.orgId,
      organization: { name: 'Công ty Đại Phát', slug: 'dai-phat' },
      user: { fullName: 'Nguyễn Văn Hảo', email: 'hao@test.local' },
      createdAt: new Date('2026-12-01T01:00:00Z'),
      periodStart: new Date('2026-11-01T00:00:00Z'),
      periodEnd: new Date('2026-12-01T00:00:00Z'),
      status: 'PENDING',
      amount: new Prisma.Decimal(11),
    });
    const { buffer } = await service.renderPdf(owner, 'inv-1');
    // The font's character map lists every letter it can show, so a missing one is garbled.
    const map = pdfStreams(buffer).find((text) => text.includes('beginbfrange')) ?? '';
    for (const letter of 'ễăảĐạáô')
      expect(map).toContain(letter.charCodeAt(0).toString(16).padStart(4, '0'));
  });

  it('neutralises spreadsheet formulas in CSV cells', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('INV-1')).toBe('"INV-1"');
  });
});
