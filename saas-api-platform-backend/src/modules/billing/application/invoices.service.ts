import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { randomInt } from 'crypto';
import * as PDFDocument from 'pdfkit';
import { AuthUser } from '../../../shared/auth/auth-user';
import { toPageResponse } from '../../../shared/http/api-response';
import { PaginationQueryDto } from '../../../shared/http/pagination.dto';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';

const PUBLIC_USER = { select: { id: true, email: true, fullName: true } } as const;
const PRICE_PER_REQUEST_USD = 0.05;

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
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async generateFromUsage(user: AuthUser) {
    const subscriptions = await this.prisma.subscription.findMany({
      where: { userId: user.userId, status: 'ACTIVE', isDeleted: false },
      include: { product: true },
    });
    const requests = Number((await this.redis.get(`telemetry:total:${user.userId}`)) ?? 0);
    const amount =
      subscriptions.reduce((sum, sub) => sum + Number(sub.product.basePrice), 0) +
      requests * PRICE_PER_REQUEST_USD;
    if (amount <= 0) {
      throw new BadRequestException('Chưa có phí phát sinh để lập hóa đơn');
    }

    const invoiceNumber = newInvoiceNumber();
    const invoice = await this.prisma.invoice.create({
      data: {
        invoiceNumber,
        userId: user.userId,
        amount: Number(amount.toFixed(2)),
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
        content: `Hóa đơn ${invoiceNumber} trị giá $${amount.toFixed(2)} sẵn sàng thanh toán.`,
        type: 'BILLING',
      },
    });
    return { ...invoice, s3PdfUrl: `/api/v1/invoices/${invoice.id}/pdf` };
  }

  mine(user: AuthUser) {
    return this.prisma.invoice.findMany({
      where: { userId: user.userId, isDeleted: false },
      include: { user: PUBLIC_USER },
      orderBy: { createdAt: 'desc' },
    });
  }

  async all(query: PaginationQueryDto) {
    const where = { isDeleted: false };
    const [items, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: { user: PUBLIC_USER },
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
      include: { user: PUBLIC_USER },
    });
    if (!invoice || (invoice.userId !== user.userId && user.role !== UserRole.ADMIN)) {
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
      doc.text(`Customer: ${invoice.user.fullName} (${invoice.user.email})`);
      doc.text(`Issued at: ${invoice.createdAt.toISOString()}`);
      doc.text(`Status: ${invoice.status}`).moveDown();
      doc.fontSize(16).text(`Total: $${Number(invoice.amount).toFixed(2)} USD`);
      doc.end();
    });
    return { fileName: `invoice-${invoice.invoiceNumber}.pdf`, buffer };
  }

  async exportCsv(user: AuthUser): Promise<Buffer> {
    const invoices = await this.prisma.invoice.findMany({
      where: { userId: user.userId, isDeleted: false },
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
