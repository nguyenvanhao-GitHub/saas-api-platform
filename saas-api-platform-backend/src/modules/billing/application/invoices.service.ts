import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { randomInt } from 'crypto';
import * as PDFDocument from 'pdfkit';
import { AuthUser } from '../../../shared/auth/auth-user';
import { toPageResponse } from '../../../shared/http/api-response';
import { PaginationQueryDto } from '../../../shared/http/pagination.dto';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { PricingRules } from '../domain/pricing.rules';

const PUBLIC_USER = { select: { id: true, email: true, fullName: true } } as const;
const ORG_SUMMARY = { select: { id: true, name: true, slug: true } } as const;
/** Prices on the public pricing page exclude VAT; invoices include it. */
export const VAT_RATE = 0.1;

/** First instant of the current calendar month, UTC: the billing period start. */
export function billingPeriodStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function newInvoiceNumber(now = new Date()): string {
  return `INV-${now.getFullYear()}-${Date.now().toString().slice(-7)}${randomInt(100, 999)}`;
}

/** Escape a value for CSV and neutralise spreadsheet formula injection. */
export function csvCell(value: string | number): string {
  const text = String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

@Injectable()
export class InvoicesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Bills the organization for its active plans this month. Usage is the
   * gateway traffic of the organization since the start of the month, priced
   * with the same rules as the public estimator, on the first metered or
   * tiered plan (an organization's traffic is not split between products).
   */
  async generateFromUsage(user: AuthUser) {
    const subscriptions = await this.prisma.subscription.findMany({
      where: { organizationId: user.orgId, status: 'ACTIVE', isDeleted: false },
      include: { product: true },
      orderBy: { createdAt: 'asc' },
    });
    const requests = await this.prisma.requestTrace.count({
      where: { organizationId: user.orgId, timestamp: { gte: billingPeriodStart() } },
    });
    const usagePlan = subscriptions.find((sub) => sub.product.planType !== 'FIXED');
    const subtotal = subscriptions.reduce(
      (sum, sub) =>
        sum +
        PricingRules.calculate({
          planType: sub.product.planType as 'FIXED' | 'METERED' | 'TIERED',
          basePriceUsd: Number(sub.product.basePrice),
          requestsUsed: sub === usagePlan ? requests : 0,
          vatRate: 0,
        }).subtotalUsd,
      0,
    );
    const amount = Number((subtotal * (1 + VAT_RATE)).toFixed(2));
    if (amount <= 0) {
      throw new BadRequestException('Chưa có phí phát sinh để lập hóa đơn');
    }

    const invoiceNumber = newInvoiceNumber();
    const invoice = await this.prisma.invoice.create({
      data: {
        invoiceNumber,
        organizationId: user.orgId,
        userId: user.userId,
        amount,
        createdBy: user.email,
      },
      include: { user: PUBLIC_USER },
    });
    await this.prisma.invoice.update({
      where: { id: invoice.id },
      data: { s3PdfUrl: `/api/v1/invoices/${invoice.id}/pdf` },
    });
    await this.prisma.notification.create({
      data: {
        userId: user.userId,
        title: 'Hóa đơn mới đã được phát hành',
        content: `Hóa đơn ${invoiceNumber} trị giá $${amount.toFixed(2)} (gồm VAT) sẵn sàng thanh toán.`,
        type: 'BILLING',
      },
    });
    return { ...invoice, s3PdfUrl: `/api/v1/invoices/${invoice.id}/pdf` };
  }

  mine(user: AuthUser) {
    return this.prisma.invoice.findMany({
      where: { organizationId: user.orgId, isDeleted: false },
      include: { user: PUBLIC_USER },
      orderBy: { createdAt: 'desc' },
    });
  }

  async all(query: PaginationQueryDto) {
    const where = { isDeleted: false };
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
      throw new NotFoundException('Không tìm thấy hóa đơn');
    }

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      doc.fontSize(20).text('SAAS API PLATFORM — INVOICE', { align: 'center' }).moveDown();
      doc.fontSize(12).text(`Invoice number: ${invoice.invoiceNumber}`);
      doc.text(`Customer: ${invoice.organization.name} (${invoice.organization.slug})`);
      doc.text(`Issued by: ${invoice.user.fullName} (${invoice.user.email})`);
      doc.text(`Issued at: ${invoice.createdAt.toISOString()}`);
      doc.text(`Status: ${invoice.status}`).moveDown();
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
