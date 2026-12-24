import { Prisma } from '@prisma/client';
import * as PDFDocument from 'pdfkit';
import { PlanLine, VAT_RATE } from '../domain/period-billing';

/** PDF readers' built-in fonts have no Vietnamese letters, so invoices embed their own. */
const PDF_FONT = require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf');

export interface PrintedInvoice {
  invoiceNumber: string;
  status: string;
  cancelReason?: string | null;
  createdAt: Date;
  periodStart: Date | null;
  periodEnd: Date | null;
  amount: Prisma.Decimal;
  amountVnd?: Prisma.Decimal | null;
  breakdown?: Prisma.JsonValue;
  organization: { name: string; slug: string };
  user: { fullName: string; email: string };
}

const day = (date: Date) => date.toISOString().slice(0, 10);
const usd = (value: number) => `$${value.toFixed(2)}`;
const count = (value: number) => value.toLocaleString('en-US');

/** Last day covered by [from, to): a period ends at the first instant of the next one. */
const lastDay = (to: Date) => day(new Date(to.getTime() - 1));

/** What the plan costs, as the label and the amount of each printed row. */
function planRows(line: Partial<PlanLine>): [string, string][] {
  const name = [line.product, line.planType].filter(Boolean).join(' · ');
  const partial = line.share != null && line.share < 1 && line.from && line.to;
  const held = partial
    ? ` (${day(new Date(line.from!))} to ${lastDay(new Date(line.to!))}, ${(line.share! * 100).toFixed(1)}% of the month)`
    : '';
  const usage = (line.tiers ?? []).reduce((sum, tier) => sum + tier.amountUsd, 0);
  const rows: [string, string][] = [[name + held, usd(Number(line.subtotal ?? 0) - usage)]];
  for (const tier of line.tiers ?? []) {
    if (tier.calls === 0 || line.planType === 'FIXED') continue;
    rows.push([
      `   ${count(tier.calls)} calls × $${tier.unitPriceUsd} — ${tier.tier}`,
      usd(tier.amountUsd),
    ]);
  }
  if (line.couponCode && line.discount) {
    rows.push([`   Coupon ${line.couponCode}`, `-${usd(line.discount)}`]);
  }
  return rows;
}

export function renderInvoicePdf(invoice: PrintedInvoice): Promise<Buffer> {
  const breakdown = (invoice.breakdown ?? {}) as {
    items?: Partial<PlanLine>[];
    rate?: number;
    vat?: number;
  };
  const lines = breakdown.items ?? [];
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, font: PDF_FONT });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const { left, right } = doc.page.margins;
    const width = doc.page.width - left - right;
    const amountWidth = 110;
    const row = (label: string, amount: string) => {
      const labelWidth = width - amountWidth - 10;
      const height = doc.heightOfString(label, { width: labelWidth });
      if (doc.y + height > doc.page.height - doc.page.margins.bottom) doc.addPage();
      const y = doc.y;
      doc.text(label, left, y, { width: labelWidth });
      doc.text(amount, left + width - amountWidth, y, { width: amountWidth, align: 'right' });
      doc.x = left;
      doc.y = y + height + 4;
    };
    const rule = () => {
      doc
        .moveTo(left, doc.y)
        .lineTo(left + width, doc.y)
        .strokeColor('#cccccc')
        .stroke();
      doc.moveDown(0.5);
    };

    doc.fontSize(18).text('SAAS API PLATFORM — INVOICE', { align: 'center' }).moveDown();
    doc.fontSize(11).text(`Invoice number: ${invoice.invoiceNumber}`);
    doc.text(`Customer: ${invoice.organization.name} (${invoice.organization.slug})`);
    doc.text(`Contact: ${invoice.user.fullName} (${invoice.user.email})`);
    doc.text(`Issued on: ${day(invoice.createdAt)} (UTC)`);
    if (invoice.periodStart && invoice.periodEnd) {
      doc.text(
        `Billing period: ${day(invoice.periodStart)} to ${lastDay(invoice.periodEnd)} (UTC)`,
      );
    }
    doc.text(`Status: ${invoice.status}`);
    if (invoice.cancelReason) doc.text(`Cancelled because: ${invoice.cancelReason}`);
    doc.moveDown();

    const total = Number(invoice.amount);
    if (lines.length) {
      rule();
      doc.fontSize(10);
      for (const line of lines) for (const [label, amount] of planRows(line)) row(label, amount);
      rule();
      const net = lines.reduce(
        (sum, line) => sum + Number(line.subtotal ?? 0) - Number(line.discount ?? 0),
        0,
      );
      row('Subtotal', usd(net));
      row(`VAT ${(breakdown.vat ?? VAT_RATE) * 100}%`, usd(total - net));
    }
    doc.fontSize(14);
    row('Total (VAT included)', usd(total));
    if (invoice.amountVnd != null) {
      doc.fontSize(11);
      const rate = breakdown.rate ? ` (1 USD = ${count(breakdown.rate)} VND)` : '';
      row(`To transfer${rate}`, `${count(Number(invoice.amountVnd))} VND`);
    }
    doc.end();
  });
}
