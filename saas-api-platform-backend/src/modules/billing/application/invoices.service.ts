import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, UserRole } from '@prisma/client';
import { randomInt } from 'crypto';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { toPageResponse } from '../../../shared/http/api-response';
import { PaginationQueryDto } from '../../../shared/http/pagination.dto';
import { notificationContent } from '../../../shared/i18n/notifications';
import { t } from '../../../shared/i18n/translate';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { Period, VAT_RATE } from '../domain/period-billing';
import {
  billingPeriodStart,
  closedBillingPeriod,
  currentBillingPeriod,
} from '../domain/pricing.rules';
import { WebhooksService } from '../../webhooks/application/webhooks.service';
import { ListInvoicesQuery } from '../presentation/http/dto/billing.dto';
import { renderInvoicePdf } from './invoice-pdf';
import { organizationBill } from './period-bill';

const PUBLIC_USER = { select: { id: true, email: true, fullName: true } } as const;
const ORG_SUMMARY = { select: { id: true, name: true, slug: true } } as const;

/** Who an invoice is issued for, and the name the audit log shows. */
export interface InvoiceIssuer {
  orgId: string;
  userId: string;
  email: string;
}

/** The month has no charges. The monthly job skips such an organization. */
export class NothingToInvoice extends BadRequestException {
  constructor() {
    super(t('billing.nothing_to_invoice'));
  }
}

export function newInvoiceNumber(now = new Date()): string {
  return `INV-${now.getUTCFullYear()}-${now.getTime().toString().slice(-7)}${randomInt(100, 999)}`;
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
    private readonly webhooks: WebhooksService,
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

  private get rate(): number {
    return Number(this.config?.get('USD_VND_RATE', 25450) ?? 25450);
  }

  /** The invoice of the running month so far, if the plans stay as they are. */
  async estimate(user: AuthUser, now = new Date()) {
    const period = currentBillingPeriod(now);
    const bill = await organizationBill(this.prisma, user.orgId, period, this.rate);
    return {
      periodStart: period.start,
      periodEnd: period.end,
      requests: bill.requests,
      billableRequests: bill.billableRequests,
      items: bill.items,
      vat: VAT_RATE,
      amountUsd: bill.amount.toNumber(),
      amountVnd: bill.amountVnd.toNumber(),
    };
  }

  /** Invoices for real customers start only once INVOICING_ENABLED says so. */
  get canIssue(): boolean {
    return this.config?.get('NODE_ENV') !== 'production' || this.issuesMonthly;
  }

  get issuesMonthly(): boolean {
    return this.config?.get('INVOICING_ENABLED') === 'true';
  }

  /** Issued by hand, for the last month that has ended. */
  async generateFromUsage(user: AuthUser) {
    if (!this.canIssue) throw new BadRequestException(t('billing.invoicing_off'));
    return this.issue(user);
  }

  // Bills a month that has ended, never the running one: an organization gets one
  // invoice per month, so calls made after an early invoice would never be billed.
  async issue(issuer: InvoiceIssuer, period: Period = closedBillingPeriod()) {
    const { start: periodStart, end: periodEnd } = period;
    const organizationId = issuer.orgId;
    const find = () =>
      this.prisma.invoice.findFirst({
        where: { organizationId, periodStart, status: { not: 'CANCELLED' } },
        include: { user: PUBLIC_USER },
      });
    const existing = await find();
    if (existing) return existing;
    try {
      const issued = await this.prisma.$transaction(
        async (db) => {
          const pending = await db.usageEvent.count({
            where: {
              organizationId,
              occurredAt: { gte: periodStart, lt: periodEnd },
              state: 'PENDING',
            },
          });
          if (pending) throw new BadRequestException(t('billing.pending_usage'));
          const rate = this.rate;
          const { items, requests, billableRequests, amount, amountVnd } = await organizationBill(
            db,
            organizationId,
            period,
            rate,
          );
          if (amount.lte(0)) throw new NothingToInvoice();
          const invoiceNumber = newInvoiceNumber();
          const breakdown = {
            items,
            requests,
            billableRequests,
            rate,
            vat: VAT_RATE,
            policy: 'delivered-2xx-prorated-v2',
          };
          const invoice = await db.invoice.create({
            data: {
              invoiceNumber,
              organizationId,
              userId: issuer.userId,
              periodStart,
              periodEnd,
              amount,
              amountVnd,
              breakdown: breakdown as unknown as Prisma.InputJsonObject,
              createdBy: issuer.email,
            },
          });
          await db.notification.create({
            data: {
              userId: issuer.userId,
              ...notificationContent('invoice_issued', {
                invoiceNumber,
                amount: amount.toFixed(2),
              }),
              type: 'BILLING',
            },
          });
          await this.audit.record(
            issuer,
            {
              action: 'INVOICE_ISSUED',
              resourceType: 'INVOICE',
              resourceId: invoice.id,
              description: `${invoiceNumber} $${amount.toFixed(2)}`,
            },
            db,
          );
          await this.webhooks.publish(
            organizationId,
            'invoice.issued',
            {
              invoiceId: invoice.id,
              invoiceNumber,
              periodStart,
              periodEnd,
              amountUsd: amount.toNumber(),
              amountVnd: amountVnd.toNumber(),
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
      this.realtime.emitNotification(issuer.userId, { event: 'invoice:issued' });
      return issued;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const winner = await find();
        if (winner) return winner;
      }
      throw error;
    }
  }

  /**
   * Withdraws an unpaid invoice. It stays on record with the reason, and a corrected
   * one can be issued for the same month.
   */
  async cancel(admin: AuthUser, id: string, reason: string) {
    const invoice = await this.prisma.invoice.findFirst({ where: { id, isDeleted: false } });
    if (!invoice) throw new NotFoundException(t('billing.invoice_not_found'));
    const { invoiceNumber, organizationId } = invoice;
    const cancelled = await this.prisma.$transaction(async (db) => {
      // Conditional, so a transfer that arrives at the same moment wins or loses as a whole.
      const { count } = await db.invoice.updateMany({
        where: { id, status: 'PENDING' },
        data: { status: 'CANCELLED', cancelReason: reason, updatedBy: admin.email },
      });
      if (count === 0) throw new ConflictException(t('billing.invoice_not_pending'));
      await db.notification.create({
        data: {
          userId: invoice.userId,
          ...notificationContent('invoice_cancelled', { invoiceNumber, reason }),
          type: 'BILLING',
        },
      });
      await this.audit.record(
        { ...admin, orgId: organizationId },
        {
          action: 'INVOICE_CANCELLED',
          resourceType: 'INVOICE',
          resourceId: id,
          description: `${invoiceNumber}: ${reason}`,
        },
        db,
      );
      const data = { invoiceId: id, invoiceNumber, reason };
      await this.webhooks.publish(organizationId, 'invoice.cancelled', data, db);
      return db.invoice.findUniqueOrThrow({
        where: { id },
        include: { user: PUBLIC_USER, organization: ORG_SUMMARY },
      });
    });
    this.realtime.emitNotification(invoice.userId, { event: 'invoice:cancelled', invoiceId: id });
    return cancelled;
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
    const buffer = await renderInvoicePdf(invoice);
    return { fileName: `invoice-${invoice.invoiceNumber}.pdf`, buffer };
  }

  async exportCsv(user: AuthUser): Promise<Buffer> {
    const invoices = await this.prisma.invoice.findMany({
      where: { organizationId: user.orgId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
    const lines = ['Invoice Number,Month,Issue Date,Amount (USD),Amount (VND),Status'];
    for (const inv of invoices) {
      lines.push(
        [
          csvCell(inv.invoiceNumber),
          csvCell(inv.periodStart?.toISOString().slice(0, 7) ?? ''),
          csvCell(inv.createdAt.toISOString()),
          Number(inv.amount).toFixed(2),
          inv.amountVnd?.toFixed(0) ?? '',
          csvCell(inv.status),
        ].join(','),
      );
    }
    // BOM so Excel opens the UTF-8 file with Vietnamese characters intact.
    return Buffer.from(`\uFEFF${lines.join('\n')}\n`, 'utf-8');
  }
}
