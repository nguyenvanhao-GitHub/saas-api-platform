import { Prisma } from '@prisma/client';
import { billPeriod, Period, PeriodBill, usageSpans } from '../domain/period-billing';

export interface OrganizationBill extends PeriodBill {
  /** Every delivered call of the month, also those no usage plan covers. */
  requests: number;
  /** The delivered calls that count towards the included calls and the tiers. */
  billableRequests: number;
}

/**
 * What an organization owes for a month, from the plans it held and the calls in the
 * ledger. Invoices, the estimate of the running month and the operator's review all
 * read it from here, so they cannot disagree.
 */
export async function organizationBill(
  db: Prisma.TransactionClient,
  organizationId: string,
  period: Period,
  rate: number,
): Promise<OrganizationBill> {
  const { start, end } = period;
  const plans = await db.subscription.findMany({
    where: {
      organizationId,
      isDeleted: false,
      createdAt: { lt: end },
      OR: [{ status: 'ACTIVE' }, { status: 'CANCELLED', cancelledAt: { gt: start } }],
    },
    include: { product: { select: { name: true } } },
  });
  const spans = usageSpans(plans, period);
  const edges = Prisma.join(spans.map(({ from }) => Prisma.sql`${from}::timestamptz`));
  const counted = await db.$queryRaw<{ span: number; calls: number }[]>(Prisma.sql`
    SELECT width_bucket("occurredAt", ARRAY[${edges}]) AS span, count(*)::int AS calls
    FROM usage_events
    WHERE "organizationId"=${organizationId}::uuid AND state='DELIVERED'
      AND "occurredAt">=${start} AND "occurredAt"<${end}
    GROUP BY 1`);
  const calls = spans.map((_, index) => counted.find((row) => row.span === index + 1)?.calls ?? 0);
  const sum = (counts: number[]) => counts.reduce((total, count) => total + count, 0);
  return {
    ...billPeriod(plans, period, spans, calls, rate),
    requests: sum(calls),
    billableRequests: sum(calls.filter((_, index) => spans[index].planId)),
  };
}
