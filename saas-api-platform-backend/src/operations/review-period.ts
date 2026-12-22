import { Prisma, PrismaClient } from '@prisma/client';
import {
  PricingRules,
  PlanType,
  billingPeriodStart,
  savedCoupon,
} from '../modules/billing/domain/pricing.rules';
import { VAT_RATE } from '../modules/billing/application/invoices.service';
import { pgAdapter } from '../shared/prisma/pg-adapter';

export function closedPeriod(month: string, now: Date) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Invalid month');
  const start = new Date(month + '-01T00:00:00Z');
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  if (end > billingPeriodStart(now)) throw new Error('Month is still open');
  return { start, end };
}

/** Advisory only: do not reconstruct historical prices from a changed catalog. */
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
      const existing = await tx.invoice.findUnique({
        where: { organizationId_periodStart: { organizationId, periodStart: start } },
      });
      if (existing) {
        const snapshot = existing.breakdown as Prisma.JsonObject | null;
        if (existing.periodEnd?.getTime() !== end.getTime()) reasons.add('PARTIAL_INVOICE');
        if (snapshot?.requests !== requests) reasons.add('USAGE_CHANGED');
        if (existing.isDeleted || existing.status === 'CANCELLED') reasons.add('INVOICE_REVIEW');
      }
      const history = await tx.subscription.findMany({
        where: { organizationId, createdAt: { lt: end } },
        include: { product: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      for (const row of history) {
        if (row.createdAt > start || row.updatedAt > start)
          reasons.add('SUBSCRIPTION_HISTORY_REQUIRED');
      }
      const active = history.filter((row) => !row.isDeleted && row.status === 'ACTIVE');
      if (!active.length) reasons.add('NO_ACTIVE_PLAN');
      if (active.filter((row) => row.product.planType !== 'FIXED').length > 1)
        reasons.add('MULTIPLE_USAGE_PLANS');
      for (const { product } of active) {
        if (product.isDeleted || product.updatedAt > start || product.createdAt > start)
          reasons.add('PRICE_HISTORY_REQUIRED');
        if (!['FIXED', 'METERED', 'TIERED'].includes(product.planType) || product.basePrice.lt(0))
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
      const items = active.map((sub) => {
        const { id, product } = sub;
        const { planType, basePrice } = product;
        const units = planType === 'FIXED' ? 0 : requests;
        const cost = PricingRules.calculate({
          planType: planType as PlanType,
          basePriceUsd: basePrice.toNumber(),
          requestsUsed: units,
          vatRate: 0,
          ...savedCoupon(sub),
        });
        return {
          subscriptionId: id,
          productId: product.id,
          planType,
          basePrice: basePrice.toFixed(2),
          units,
          subtotal: cost.subtotalUsd,
          couponCode: sub.couponCode,
          discount: cost.discountUsd,
          tiers: cost.tierBreakdown,
        };
      });
      const amount = items
        .reduce((sum, item) => sum.plus(item.subtotal).minus(item.discount), new Prisma.Decimal(0))
        .times(new Prisma.Decimal(1).plus(VAT_RATE))
        .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
      const vnd = amount.times(rate).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
      if (existing && (!existing.amount.eq(amount) || !existing.amountVnd?.eq(vnd)))
        reasons.add('AMOUNT_CHANGED');
      return {
        ...totals,
        state: reasons.size ? ('REVIEW' as const) : ('PREVIEW' as const),
        reasons: [...reasons],
        estimate: { items, usd: amount.toFixed(2), vnd: vnd.toFixed(0) },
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
