import { Prisma, PrismaClient } from '@prisma/client';
import { organizationBill } from '../modules/billing/application/period-bill';
import { VAT_RATE } from '../modules/billing/domain/period-billing';
import { billingPeriodStart } from '../modules/billing/domain/pricing.rules';
import { pgAdapter } from '../shared/prisma/pg-adapter';

export function closedPeriod(month: string, now: Date) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Invalid month');
  const start = new Date(month + '-01T00:00:00Z');
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  if (end > billingPeriodStart(now)) throw new Error('Month is still open');
  return { start, end };
}

/**
 * Advisory only: calculates a closed month again from the plans and the ledger, and
 * compares it with the invoice. It never writes.
 */
export async function reviewPeriod(
  db: PrismaClient,
  organizationId: string,
  month: string,
  rate: number,
) {
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('An explicit FX rate is required');
  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const [clock] = await tx.$queryRaw<{ now: Date }[]>`SELECT now() AS now`;
      const { start, end } = closedPeriod(month, clock.now);
      await tx.organization.findFirstOrThrow({
        where: { id: organizationId, isDeleted: false },
        select: { id: true },
      });
      const usage = { organizationId, occurredAt: { gte: start, lt: end } };
      const count = (state: string) => tx.usageEvent.count({ where: { ...usage, state } });
      const requests = await count('DELIVERED');
      const pending = await count('PENDING');
      const aborted = await count('ABORTED');
      const cached = await tx.usageEvent.count({
        where: { ...usage, state: 'DELIVERED', cached: true },
      });
      const invalid = await tx.usageEvent.count({
        where: {
          ...usage,
          OR: [
            { state: { notIn: ['DELIVERED', 'PENDING', 'ABORTED'] } },
            { state: 'DELIVERED', httpStatus: { lt: 200 } },
            { state: 'DELIVERED', httpStatus: { gte: 300 } },
          ],
        },
      });
      const reasons = new Set<string>();
      if (pending) reasons.add('UNRESOLVED_DELIVERY');
      if (invalid) reasons.add('INVALID_LEDGER');
      const existing = await tx.invoice.findFirst({
        where: { organizationId, periodStart: start, status: { not: 'CANCELLED' } },
      });
      if (existing) {
        const snapshot = existing.breakdown as Prisma.JsonObject | null;
        if (existing.periodEnd?.getTime() !== end.getTime()) reasons.add('PARTIAL_INVOICE');
        if (snapshot?.requests !== requests) reasons.add('USAGE_CHANGED');
        if (existing.isDeleted) reasons.add('INVOICE_REVIEW');
      }
      const bill = await organizationBill(tx, organizationId, { start, end }, rate);
      if (!bill.items.length) reasons.add('NO_PLAN');
      for (const { planType, basePrice } of bill.items) {
        if (!['FIXED', 'METERED', 'TIERED'].includes(planType) || Number(basePrice) < 0)
          reasons.add('INVALID_PLAN');
      }
      const totals = {
        organizationId,
        month,
        start,
        end,
        requests,
        cached,
        aborted,
        pending,
        invalid,
        rate,
        vat: VAT_RATE,
        invoiceId: existing?.id ?? null,
      };
      if (reasons.size)
        return { ...totals, state: 'REVIEW' as const, reasons: [...reasons], estimate: null };
      const { items, amount, amountVnd } = bill;
      if (existing && (!existing.amount.eq(amount) || !existing.amountVnd?.eq(amountVnd)))
        reasons.add('AMOUNT_CHANGED');
      return {
        ...totals,
        state: reasons.size ? ('REVIEW' as const) : ('PREVIEW' as const),
        reasons: [...reasons],
        estimate: { items, usd: amount.toFixed(2), vnd: amountVnd.toFixed(0) },
      };
    },
    { isolationLevel: 'RepeatableRead', timeout: 30000 },
  );
}

async function main() {
  const [id, month, rate, ...rest] = process.argv.slice(2);
  if (!process.env.DATABASE_URL || !id || !month || !rate || rest.length)
    throw new Error('Missing parameters');
  const db = new PrismaClient({ adapter: pgAdapter(process.env.DATABASE_URL, 1) });
  try {
    const report = await reviewPeriod(db, id, month, Number(rate));
    process.stdout.write(JSON.stringify(report) + '\n');
    if (report.state === 'REVIEW') process.exitCode = 2;
  } finally {
    await db.$disconnect();
  }
}
if (require.main === module)
  main().catch(() => {
    console.error(
      'Unable to review period. Check database, organization UUID, closed YYYY-MM and explicit rate.',
    );
    process.exitCode = 1;
  });
