import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, UserRole } from '@prisma/client';
import { randomInt } from 'crypto';
import * as PDFDocument from 'pdfkit';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { toPageResponse } from '../../../shared/http/api-response';
import { PaginationQueryDto } from '../../../shared/http/pagination.dto';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { ListInvoicesQuery } from '../presentation/http/dto/billing.dto';
import {
  billingPeriodStart,
  closedBillingPeriod,
  PricingRules,
  savedCoupon,
} from '../domain/pricing.rules';
import { t } from '../../../shared/i18n/translate';
import { notificationContent } from '../../../shared/i18n/notifications';

const PUBLIC_USER = { select: { id: true, email: true, fullName: true } } as const;
const ORG_SUMMARY = { select: { id: true, name: true, slug: true } } as const;
/** PDF readers' built-in fonts have no Vietnamese letters, so invoices embed their own. */
const PDF_FONT = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf');
/** Prices on the public pricing page exclude VAT; invoices include it. */
export const VAT_RATE = 0.1;

export { billingPeriodStart };

export function newInvoiceNumber(now = new Date()): string {
  return `INV-${now.getFullYear()}-${Date.now().toString().slice(-7)}${randomInt(100, 999)}`;
}

const utcDay = (date: Date) => date.toISOString().slice(0, 10);

/** Lines of an invoice that a coupon made cheaper. Older invoices have no discount. */
function discountedItems(breakdown: Prisma.JsonValue) {
  const { items = [] } = (breakdown ?? {}) as {
    items?: { couponCode?: string | null; discount?: number }[];
  };
  return items.flatMap(({ couponCode, discount }) =>
    couponCode && discount ? [{ couponCode, discount }] : [],
  );
}

/** Escape a value for CSV and neutralise spreadsheet formula injection. */
export function csvCell(value: string | number): string {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly realtime: RealtimeGateway,
    private readonly config?: ConfigService,
  ) {}

  dailyUsage(user: AuthUser) {
    return this.prisma.$queryRaw(Prisma.sql`
      SELECT to_char("occurredAt" AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,
        count(*) FILTER (WHERE state='DELIVERED')::int AS delivered,
        count(*) FILTER (WHERE state='DELIVERED' AND cached)::int AS cached,
        count(*) FILTER (WHERE state='PENDING')::int AS pending,
        count(*) FILTER (WHERE state='ABORTED')::int AS aborted
      FROM usage_events
      WHERE "organizationId"=${user.orgId}::uuid AND "occurredAt">=${billingPeriodStart()} AND "occurredAt"<now()
      GROUP BY 1 ORDER BY 1`);
  }

  // Bills the last month that has ended, never the running one: an invoice is
  // unique per month, so calls made after an early invoice would never be billed.
  // Sandbox only. A commercial invoice still needs price and plan history.
  async generateFromUsage(user: AuthUser) {
    if (this.config?.get('NODE_ENV') === 'production')
      throw new BadRequestException(t('billing.sandbox_off'));
    const { start: periodStart, end: periodEnd } = closedBillingPeriod();
    const organizationId = user.orgId;
    const where = { organizationId_periodStart: { organizationId, periodStart } };
    const existing = await this.prisma.invoice.findUnique({
      where,
      include: { user: PUBLIC_USER },
    });
    if (existing) return existing;
    try {
      const issued = await this.prisma.$transaction(
        async (db) => {
          const subscriptions = await db.subscription.findMany({
            // Plans held when the month closed. Cancelling afterwards does not
            // waive that month, and a plan bought afterwards is not charged for it.
            where: {
              organizationId,
              isDeleted: false,
              createdAt: { lt: periodEnd },
              OR: [{ status: 'ACTIVE' }, { status: 'CANCELLED', cancelledAt: { gte: periodEnd } }],
            },
            include: { product: true },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          });
          const usage = { organizationId, occurredAt: { gte: periodStart, lt: periodEnd } };
          if (await db.usageEvent.count({ where: { ...usage, state: 'PENDING' } }))
            throw new BadRequestException(t('billing.pending_usage'));
          const requests = await db.usageEvent.count({ where: { ...usage, state: 'DELIVERED' } });
          const usagePlan = subscriptions.find((sub) => sub.product.planType !== 'FIXED');
          const items = subscriptions.map((sub) => {
            const { planType, basePrice } = sub.product;
            const units = sub === usagePlan ? requests : 0;
            const cost = PricingRules.calculate({
              planType: planType as 'FIXED' | 'METERED' | 'TIERED',
              basePriceUsd: Number(basePrice),
              requestsUsed: units,
              vatRate: 0,
              ...savedCoupon(sub),
            });
            return {
              subscriptionId: sub.id,
              planType,
              units,
              basePrice: basePrice.toString(),
              subtotal: cost.subtotalUsd,
              couponCode: sub.couponCode,
              discount: cost.discountUsd,
              tiers: cost.tierBreakdown,
            };
          });
          const amount = items
            .reduce(
              (sum, item) => sum.plus(item.subtotal).minus(item.discount),
              new Prisma.Decimal(0),
            )
            .times(new Prisma.Decimal(1).plus(VAT_RATE))
            .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
          if (amount.lte(0)) throw new BadRequestException(t('billing.nothing_to_invoice'));
          const rate = Number(this.config?.get('USD_VND_RATE', 25450) ?? 25450);
          const invoiceNumber = newInvoiceNumber();
          const invoice = await db.invoice.create({
            data: {
              invoiceNumber,
              organizationId,
              userId: user.userId,
              periodStart,
              periodEnd,
              amount,
              amountVnd: amount.times(rate).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP),
              breakdown: { items, requests, rate, vat: VAT_RATE, policy: 'delivered-2xx-v1' },
              createdBy: user.email,
            },
          });
          await db.notification.create({
            data: {
              userId: user.userId,
              ...notificationContent('invoice_issued', {
                invoiceNumber,
                amount: amount.toFixed(2),
              }),
              type: 'BILLING',
            },
          });
          await this.audit.record(
            user,
            {
              action: 'INVOICE_ISSUED',
              resourceType: 'INVOICE',
              resourceId: invoice.id,
              description: `${invoiceNumber} $${amount.toFixed(2)}`,
            },
            db,
          );
          return db.invoice.update({
            include: { user: PUBLIC_USER },
            where: { id: invoice.id },
            data: { s3PdfUrl: '/api/v1/invoices/' + invoice.id + '/pdf' },
          });
        },
        { isolationLevel: 'RepeatableRead' },
      );
      this.realtime.emitNotification(user.userId, { event: 'invoice:issued' });
      return issued;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const winner = await this.prisma.invoice.findUnique({
          where,
          include: { user: PUBLIC_USER },
        });
        if (winner) return winner;
      }
      throw error;
    }
  }

  async mine(user: AuthUser, query: PaginationQueryDto) {
    const where = { organizationId: user.orgId, isDeleted: false };
    const [items, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: { user: PUBLIC_USER },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: query.skip,
        take: query.size,
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return toPageResponse(items, total, query.page, query.size);
  }

  async all(query: ListInvoicesQuery) {
    const where = { isDeleted: false, status: query.status };
    const [items, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: { user: PUBLIC_USER, organization: ORG_SUMMARY },
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: query.size,
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return toPageResponse(items, total, query.page, query.size);
  }

  async renderPdf(user: AuthUser, id: string): Promise<{ fileName: string; buffer: Buffer }> {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, isDeleted: false },
      include: { user: PUBLIC_USER, organization: ORG_SUMMARY },
    });
    if (!invoice || (invoice.organizationId !== user.orgId && user.role !== UserRole.ADMIN)) {
      throw new NotFoundException(t('billing.invoice_not_found'));
    }

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50, font: PDF_FONT });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.fontSize(20).text('SAAS API PLATFORM — INVOICE', { align: 'center' }).moveDown();
      doc.fontSize(12).text(`Invoice number: ${invoice.invoiceNumber}`);
      doc.text(`Customer: ${invoice.organization.name} (${invoice.organization.slug})`);
      doc.text(`Issued by: ${invoice.user.fullName} (${invoice.user.email})`);
      doc.text(`Issued at: ${invoice.createdAt.toISOString()}`);
      if (invoice.periodStart && invoice.periodEnd) {
        const lastDay = new Date(invoice.periodEnd.getTime() - 1);
        doc.text(`Billing period: ${utcDay(invoice.periodStart)} to ${utcDay(lastDay)} (UTC)`);
      }
      doc.text(`Status: ${invoice.status}`).moveDown();
      for (const { couponCode, discount } of discountedItems(invoice.breakdown)) {
        doc.text(`Coupon ${couponCode}: -$${discount.toFixed(2)} USD`);
      }
      doc.fontSize(16).text(`Total: $${Number(invoice.amount).toFixed(2)} USD (VAT included)`);
      doc.end();
    });
    return { fileName: `invoice-${invoice.invoiceNumber}.pdf`, buffer };
  }

  async exportCsv(user: AuthUser): Promise<Buffer> {
    const invoices = await this.prisma.invoice.findMany({
      where: { organizationId: user.orgId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
    const lines = ['Invoice Number,Issue Date,Amount (USD),Status'];
    for (const inv of invoices) {
      lines.push(
        [
          csvCell(inv.invoiceNumber),
          csvCell(inv.createdAt.toISOString()),
          Number(inv.amount).toFixed(2),
          csvCell(inv.status),
        ].join(','),
      );
    }
    // BOM so Excel opens the UTF-8 file with Vietnamese characters intact.
    return Buffer.from(`\uFEFF${lines.join('\n')}\n`, 'utf-8');
  }
}
