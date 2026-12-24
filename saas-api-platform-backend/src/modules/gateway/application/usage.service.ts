import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';

interface TotalsRow {
  total: bigint;
  success: bigint;
  rate_limited: bigint;
  server_errors: bigint;
  last_minute: bigint;
  avg_ms: number | null;
  p95_ms: number | null;
}

interface PerApiRow {
  slug: string;
  name: string;
  calls: bigint;
  errors: bigint;
  p95_ms: number | null;
}

/** Usage of the caller's organization, aggregated in SQL (percentiles included). */
@Injectable()
export class UsageService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(user: AuthUser, windowHours = 24) {
    const since = new Date(Date.now() - windowHours * 3600_000);
    const minuteAgo = new Date(Date.now() - 60_000);

    const [[totals], perApi, activeKeys, upstreamApis] = await Promise.all([
      this.prisma.$queryRaw<TotalsRow[]>(Prisma.sql`
        SELECT count(*)                                              AS total,
               count(*) FILTER (WHERE http_status < 400)             AS success,
               count(*) FILTER (WHERE http_status = 429)             AS rate_limited,
               count(*) FILTER (WHERE http_status >= 500)            AS server_errors,
               count(*) FILTER (WHERE "timestamp" >= ${minuteAgo})   AS last_minute,
               avg(duration_ms)::float                               AS avg_ms,
               percentile_cont(0.95) WITHIN GROUP (ORDER BY duration_ms)::float AS p95_ms
        FROM request_traces
        WHERE organization_id = ${user.orgId}::uuid AND "timestamp" >= ${since}`),
      this.prisma.$queryRaw<PerApiRow[]>(Prisma.sql`
        SELECT u.slug, u.name,
               count(*)                                              AS calls,
               count(*) FILTER (WHERE t.http_status >= 500)          AS errors,
               percentile_cont(0.95) WITHIN GROUP (ORDER BY t.duration_ms)::float AS p95_ms
        FROM request_traces t
        JOIN upstream_apis u ON u.id = t.upstream_api_id
        WHERE t.organization_id = ${user.orgId}::uuid AND t."timestamp" >= ${since}
        GROUP BY u.slug, u.name
        ORDER BY calls DESC`),
      this.prisma.apiKey.count({
        where: {
          organizationId: user.orgId,
          isDeleted: false,
          isActive: true,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      }),
      this.prisma.upstreamApi.count({ where: { organizationId: user.orgId, isDeleted: false } }),
    ]);

    const total = Number(totals?.total ?? 0);
    return {
      windowHours,
      totalRequests: total,
      requestsLastMinute: Number(totals?.last_minute ?? 0),
      successRate: total ? Number(((Number(totals.success) / total) * 100).toFixed(2)) : 0,
      rateLimited: Number(totals?.rate_limited ?? 0),
      serverErrors: Number(totals?.server_errors ?? 0),
      avgLatencyMs: Math.round(totals?.avg_ms ?? 0),
      p95LatencyMs: Math.round(totals?.p95_ms ?? 0),
      activeApiKeys: activeKeys,
      upstreamApis,
      perApi: perApi.map((row) => ({
        slug: row.slug,
        name: row.name,
        calls: Number(row.calls),
        errors: Number(row.errors),
        p95LatencyMs: Math.round(row.p95_ms ?? 0),
      })),
    };
  }
}
