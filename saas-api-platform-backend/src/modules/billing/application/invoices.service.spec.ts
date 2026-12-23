import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import * as PDFDocument from 'pdfkit';
import { inflateSync } from 'zlib';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PaginationQueryDto } from '../../../shared/http/pagination.dto';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { NotifierService } from '../../../shared/realtime/notifier.service';
import { WebhooksService } from '../../webhooks/application/webhooks.service';
import { billingPeriodStart, closedBillingPeriod } from '../domain/pricing.rules';
import { csvCell, InvoicesService, newInvoiceNumber } from './invoices.service';

const owner = {
  userId: 'u-1',
  orgId: 'org-1',
  email: 'owner@test',
  role: 'USER',
  orgRole: 'OWNER',
} as AuthUser;

function plan(planType: string, basePrice: number, createdAt: string, coupon = {}) {
  return {
    id: `sub-${createdAt}`,
    status: 'ACTIVE',
    createdAt: new Date(createdAt),
    cancelledAt: null as Date | null,
    planType,
    basePrice: new Prisma.Decimal(basePrice),
    couponCode: null,
    couponDiscountType: null,
    couponDiscountValue: null,
    ...coupon,
    product: { name: `Plan ${planType}` },
  };
}

/** `requests` are the delivered calls of the month, all within its first usage span. */
function setup(
  subscriptions: ReturnType<typeof plan>[],
  requests: number,
  settings: Record<string, string> = {},
) {
  let invoice: Record<string, unknown> = {};
  const prisma = {
    $transaction: (work: (db: unknown) => unknown) => work(prisma),
    subscription: { findMany: jest.fn().mockResolvedValue(subscriptions) },
    usageEvent: { count: jest.fn().mockResolvedValue(0) },
    $queryRaw: jest.fn().mockResolvedValue([{ span: 1, calls: requests }]),
    invoice: {
      create: jest.fn(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve((invoice = { id: 'inv-1', ...data, amount: Number(data.amount) })),
      ),
      update: jest.fn(async () => invoice),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest.fn(async () => invoice),
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([{ id: 'inv-9' }]),
      count: jest.fn().mockResolvedValue(21),
    },
  };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const notifier = {
    store: jest.fn().mockResolvedValue(undefined),
    announce: jest.fn(),
    memberOrOwner: jest.fn((_organizationId: string, userId: string) => Promise.resolve(userId)),
  };
  const webhooks = { publish: jest.fn().mockResolvedValue(0) };
  const service = new InvoicesService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditService,
    notifier as unknown as NotifierService,
    webhooks as unknown as WebhooksService,
    { get: (key: string, fallback?: string) => settings[key] ?? fallback } as ConfigService,
  );
  return { service, prisma, audit, notifier, webhooks };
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
      [plan('FIXED', 29, '2025-01-01'), plan('METERED', 49, '2025-01-02')],
      3_000,
    );
    const period = closedBillingPeriod();
    const invoice = await service.generateFromUsage(owner);

    // 29 + 49 + (3,000 - 1,000 free) x $0.005 = 88; + 10% VAT = 96.80
    expect(invoice).toMatchObject({ organizationId: 'org-1', userId: 'u-1', amount: 96.8 });
    expect(prisma.invoice.create.mock.calls[0][0].data).toMatchObject({
      periodStart: period.start,
      periodEnd: period.end,
      breakdown: { requests: 3_000, billableRequests: 3_000 },
    });
    // The running month stays open: its calls go on the next invoice.
    expect(period.end.getTime()).toBeLessThanOrEqual(billingPeriodStart().getTime());
  });

  it('tells the console that a notification is waiting once the invoice is saved', async () => {
    const { service, notifier, webhooks } = setup([plan('FIXED', 29, '2025-01-01')], 0);
    await service.generateFromUsage(owner);
    expect(webhooks.publish.mock.calls[0].slice(0, 3)).toEqual([
      'org-1',
      'invoice.issued',
      expect.objectContaining({ invoiceId: 'inv-1', amountUsd: 31.9 }),
    ]);
    expect(notifier.announce).toHaveBeenCalledWith(['u-1'], { event: 'invoice:issued' });

    const failed = setup([], 0);
    await expect(failed.service.generateFromUsage(owner)).rejects.toThrow(BadRequestException);
    expect(failed.notifier.announce).not.toHaveBeenCalled();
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

  it('charges every plan held during the month, also one that ended in it', async () => {
    const { service, prisma } = setup([plan('FIXED', 29, '2025-01-01')], 0);
    const { start, end } = closedBillingPeriod();
    await service.generateFromUsage(owner);
    expect(prisma.subscription.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizationId: 'org-1',
          isDeleted: false,
          createdAt: { lt: end },
          OR: [{ status: 'ACTIVE' }, { status: 'CANCELLED', cancelledAt: { gt: start } }],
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
      [plan('FIXED', 29, '2025-01-01'), plan('METERED', 49, '2025-01-02', half)],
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
    const { service, prisma } = setup(
      [plan('METERED', 0, '2025-01-01'), plan('METERED', 0, '2025-01-02')],
      2_000,
    );
    const invoice = await service.generateFromUsage(owner);
    // (2,000 - 1,000) x $0.005 = 5, once; + VAT = 5.50
    expect(invoice.amount).toBe(5.5);
    expect(prisma.invoice.create).toHaveBeenCalledTimes(1);
  });

  it('does not issue invoices while a delivery is unresolved', async () => {
    const { service, prisma } = setup([plan('METERED', 5, '2025-01-01')], 1001);
    prisma.usageEvent.count.mockReset().mockResolvedValueOnce(1);
    await expect(service.generateFromUsage(owner)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.invoice.create).not.toHaveBeenCalled();
  });

  it('preserves the original snapshot on repeated requests', async () => {
    const { service, prisma } = setup([plan('TIERED', 5, '2025-01-01')], 9999);
    const first = await service.generateFromUsage(owner);
    expect(Number(first.amount)).toBe(55);
    expect(Number(first.amountVnd)).toBe(1399750);
    prisma.invoice.findFirst.mockResolvedValueOnce(first);
    const again = await service.generateFromUsage(owner);
    expect(again).toEqual(first);
    expect(prisma.invoice.create).toHaveBeenCalledTimes(1);
    expect(prisma.subscription.findMany).toHaveBeenCalledTimes(1);
  });

  it('refuses to issue an empty invoice', async () => {
    const { service } = setup([plan('METERED', 0, '2025-01-01')], 500);
    await expect(service.generateFromUsage(owner)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('issues in production only where invoicing was switched on', async () => {
    const plans = [plan('FIXED', 29, '2025-01-01')];
    const off = setup(plans, 0, { NODE_ENV: 'production' });
    expect(off.service).toMatchObject({ canIssue: false, issuesMonthly: false });
    await expect(off.service.generateFromUsage(owner)).rejects.toBeInstanceOf(BadRequestException);
    const on = setup(plans, 0, { NODE_ENV: 'production', INVOICING_ENABLED: 'true' });
    expect(on.service).toMatchObject({ canIssue: true, issuesMonthly: true });
    await expect(on.service.generateFromUsage(owner)).resolves.toMatchObject({ amount: 31.9 });
  });

  it('estimates the running month without writing anything', async () => {
    const { service, prisma } = setup([plan('METERED', 49, '2025-01-01')], 1_200);
    const estimate = await service.estimate(owner, new Date('2026-12-10T08:00:00Z'));
    // 49 + 200 x $0.005 = 50; + 10% VAT = 55
    expect(estimate).toMatchObject({
      periodStart: new Date('2026-12-01'),
      periodEnd: new Date('2027-01-01'),
      billableRequests: 1_200,
      amountUsd: 55,
      amountVnd: 1_399_750,
    });
    expect(prisma.invoice.create).not.toHaveBeenCalled();
  });

  describe('cancelling an invoice', () => {
    const admin = { userId: 'a-1', orgId: 'org-admin', email: 'admin@test' } as AuthUser;
    const unpaid = { id: 'inv-1', invoiceNumber: 'INV-1', organizationId: 'org-1', userId: 'u-1' };

    it('keeps it with the reason and tells the customer', async () => {
      const { service, prisma, audit, notifier, webhooks } = setup([], 0);
      prisma.invoice.findFirst.mockResolvedValue(unpaid);
      await service.cancel(admin, 'inv-1', 'Wrong plan');
      expect(prisma.invoice.updateMany).toHaveBeenCalledWith({
        where: { id: 'inv-1', status: 'PENDING' },
        data: { status: 'CANCELLED', cancelReason: 'Wrong plan', updatedBy: 'admin@test' },
      });
      expect(notifier.memberOrOwner).toHaveBeenCalledWith('org-1', 'u-1');
      expect(notifier.store.mock.calls[0].slice(0, 2)).toEqual([['u-1'], 'invoice_cancelled']);
      // The entry belongs to the customer's trail, not to the administrator's organization.
      expect(audit.record.mock.calls[0].slice(0, 2)).toMatchObject([
        { orgId: 'org-1', email: 'admin@test' },
        { action: 'INVOICE_CANCELLED', description: 'INV-1: Wrong plan' },
      ]);
      expect(notifier.announce).toHaveBeenCalledWith(['u-1'], expect.anything());
      expect(webhooks.publish.mock.calls[0].slice(0, 2)).toEqual(['org-1', 'invoice.cancelled']);
    });

    it('refuses once it is paid', async () => {
      const { service, prisma, notifier } = setup([], 0);
      prisma.invoice.findFirst.mockResolvedValue(unpaid);
      prisma.invoice.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.cancel(admin, 'inv-1', 'Too late')).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(notifier.store).not.toHaveBeenCalled();
    });
  });

  it('numbers invoices by the UTC year, whatever the server time zone is', () => {
    expect(newInvoiceNumber(new Date('2026-12-31T23:59:59Z'))).toMatch(/^INV-2026-\d{10}$/);
    expect(newInvoiceNumber(new Date('2027-01-01T00:00:00Z'))).toMatch(/^INV-2027-\d{10}$/);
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

  it('prints every line with its tiers, coupon, VAT and the amount to transfer', async () => {
    const half = {
      couponCode: 'WELCOME50',
      couponDiscountType: 'PERCENTAGE',
      couponDiscountValue: new Prisma.Decimal(50),
    };
    const issued = setup([plan('TIERED', 49, '2025-01-01', half)], 15_000);
    await issued.service.generateFromUsage(owner);
    const { data } = issued.prisma.invoice.create.mock.calls[0][0];
    const text = jest.spyOn(PDFDocument.prototype, 'text');
    issued.prisma.invoice.findFirst.mockResolvedValue({
      ...data,
      id: 'inv-1',
      status: 'PENDING',
      createdAt: new Date('2026-12-01T01:00:00Z'),
      organization: { name: 'Acme', slug: 'acme' },
      user: { fullName: 'Owner', email: 'owner@test' },
    });
    await issued.service.renderPdf(owner, 'inv-1');
    const printed = text.mock.calls.map(([line]) => line);
    text.mockRestore();
    // 49 + 45 + 15 = 109, half off = 54.50, + 10% VAT = 59.95
    expect(printed).toEqual(
      expect.arrayContaining([
        'Plan TIERED · TIERED',
        '$49.00',
        '   9,000 calls × $0.005 — Tier 2 (1,001 - 10,000)',
        '$45.00',
        '$15.00',
        '   Coupon WELCOME50',
        '-$54.50',
        'VAT 10%',
        '$5.45',
        '$59.95',
        '1,525,728 VND',
      ]),
    );
  });

  it('neutralises spreadsheet formulas in CSV cells', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('INV-1')).toBe('"INV-1"');
  });
});
