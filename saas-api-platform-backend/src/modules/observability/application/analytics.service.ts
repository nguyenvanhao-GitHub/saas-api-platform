import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { t } from '../../../shared/i18n/translate';
import { ListTracesQuery } from '../presentation/http/dto/observability.dto';

const TRACE_PAGE = 50;

const TRACE_FIELDS = {
  id: true,
  traceId: true,
  spanId: true,
  parentSpanId: true,
  serviceName: true,
  endpoint: true,
  httpMethod: true,
  httpStatus: true,
  durationMs: true,
  gatewayLatencyMs: true,
  authLatencyMs: true,
  upstreamLatencyMs: true,
  timestamp: true,
} satisfies Prisma.RequestTraceSelect;

interface HourlyRow {
  bucket: Date;
  total: bigint;
  success: bigint;
  client_errors: bigint;
  server_errors: bigint;
  rate_limited: bigint;
  avg_latency: number | null;
}

interface EndpointRow {
  endpoint: string;
  http_method: string;
  calls: bigint;
  avg_latency: number | null;
}

/**
 * Gateway traffic analytics computed with plain SQL over `request_traces`.
 * Aggregation happens in PostgreSQL (`date_trunc`, `FILTER`), so the API only
 * moves a few dozen rows regardless of traffic volume.
 */
@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(organizationId: string, windowHours = 24) {
    const since = new Date(Date.now() - windowHours * 3600_000);

    const [hourly, endpoints] = await Promise.all([
      // One row per hour, including hours without traffic, so charts get a
      // continuous axis without filling gaps on the client.
      this.prisma.$queryRaw<HourlyRow[]>(Prisma.sql`
        WITH buckets AS (
          SELECT generate_series(
                   date_trunc('hour', ${since}::timestamptz) + interval '1 hour',
                   date_trunc('hour', now()),
                   interval '1 hour') AS bucket
        )
        SELECT b.bucket,
               count(t.id)                                                AS total,
               count(t.id) FILTER (WHERE t.http_status < 400)               AS success,
               count(t.id) FILTER (WHERE t.http_status BETWEEN 400 AND 499) AS client_errors,
               count(t.id) FILTER (WHERE t.http_status >= 500)              AS server_errors,
               count(t.id) FILTER (WHERE t.http_status = 429)               AS rate_limited,
               avg(t.duration_ms)::float                                    AS avg_latency
        FROM buckets b
        LEFT JOIN request_traces t
          ON date_trunc('hour', t."timestamp") = b.bucket
         AND t.organization_id = ${organizationId}::uuid
         AND t."timestamp" >= ${since}
        GROUP BY b.bucket
        ORDER BY b.bucket`),
      this.prisma.$queryRaw<EndpointRow[]>(Prisma.sql`
        SELECT endpoint, http_method, count(*) AS calls, avg(duration_ms)::float AS avg_latency
        FROM request_traces
        WHERE organization_id = ${organizationId}::uuid AND "timestamp" >= ${since}
        GROUP BY endpoint, http_method
        ORDER BY calls DESC
        LIMIT 5`),
    ]);

    const total = hourly.reduce((sum, row) => sum + Number(row.total), 0);
    const success = hourly.reduce((sum, row) => sum + Number(row.success), 0);
    const rateLimited = hourly.reduce((sum, row) => sum + Number(row.rate_limited), 0);
    const weightedLatency = hourly.reduce(
      (sum, row) => sum + (row.avg_latency ?? 0) * Number(row.total),
      0,
    );

    return {
      totalRequests24h: total,
      successRate: total > 0 ? Number(((success / total) * 100).toFixed(2)) : 0,
      avgLatencyMs: total > 0 ? Math.round(weightedLatency / total) : 0,
      rateLimitBlocks: rateLimited,
      timeSeries: hourly.map((row) => ({
        /** Start of the hour (ISO 8601, UTC); clients format it in local time. */
        bucket: row.bucket.toISOString(),
        timeLabel: row.bucket.toISOString().slice(11, 16),
        totalRequests: Number(row.total),
        successRequests: Number(row.success),
        clientErrors: Number(row.client_errors),
        serverErrors: Number(row.server_errors),
        avgLatencyMs: Math.round(row.avg_latency ?? 0),
      })),
      topEndpoints: endpoints.map((row) => ({
        endpoint: row.endpoint,
        method: row.http_method,
        callCount: Number(row.calls),
        percentage: total > 0 ? Number(((Number(row.calls) / total) * 100).toFixed(1)) : 0,
        avgLatencyMs: Math.round(row.avg_latency ?? 0),
        category: (row.endpoint.split('/').filter(Boolean)[0] ?? 'general').toUpperCase(),
      })),
    };
  }

  /** The latest calls that match, at most TRACE_PAGE of them. */
  recentTraces(organizationId: string, { outcome, search, before }: ListTracesQuery = {}) {
    const statuses = { SUCCESS: { lt: 400 }, ERROR: { gte: 400 } };
    return this.prisma.requestTrace.findMany({
      where: {
        organizationId,
        httpStatus: outcome && statuses[outcome],
        ...(before ? { timestamp: { lt: new Date(before) } } : {}),
        ...(search
          ? { OR: [{ endpoint: { contains: search, mode: 'insensitive' } }, { traceId: search }] }
          : {}),
      },
      orderBy: { timestamp: 'desc' },
      take: TRACE_PAGE,
      select: TRACE_FIELDS,
    });
  }

  async waterfall(organizationId: string, traceId: string) {
    const trace = await this.prisma.requestTrace.findFirst({ where: { traceId, organizationId } });
    if (!trace) return null;

    const total = Math.max(1, Number(trace.durationMs));
    const authMs = Number(trace.authLatencyMs);
    const limitsMs = Number(trace.gatewayLatencyMs);
    const upstreamMs = Number(trace.upstreamLatencyMs);
    // Stages in the order ProxyService runs them. authLatencyMs covers routing,
    // the IP firewall and the API key; gatewayLatencyMs what follows up to the
    // upstream call (rate limit, cache, circuit breaker).
    const segments = [
      { key: 'auth', name: t('obs.stage_auth'), ms: authMs },
      { key: 'limits', name: t('obs.stage_limits'), ms: limitsMs },
      { key: 'upstream', name: t('obs.stage_upstream'), ms: upstreamMs },
    ];
    // A failed request is marked on the stage that rejected it: the upstream if
    // it was called, routing/firewall/key for 401, 403 and 404, otherwise the
    // limits stage (429, 413, 400, 503 from an open circuit).
    const failedAt =
      trace.httpStatus < 400
        ? null
        : upstreamMs > 0
          ? 'upstream'
          : [401, 403, 404].includes(trace.httpStatus)
            ? 'auth'
            : 'limits';
    let offset = 0;
    const spans = segments.map((segment) => {
      const widthPercent = Math.max(1, Math.round((segment.ms / total) * 100));
      const span = {
        spanId: `${trace.spanId}-${segment.key}`,
        name: segment.name,
        durationMs: segment.ms,
        offsetPercent: Math.min(99, offset),
        widthPercent,
        status: segment.key === failedAt ? 'ERROR' : 'OK',
      };
      offset += widthPercent;
      return span;
    });

    return {
      traceId: trace.traceId,
      endpoint: trace.endpoint,
      httpMethod: trace.httpMethod,
      httpStatus: trace.httpStatus,
      totalDurationMs: total,
      gatewayLatencyMs: Number(trace.gatewayLatencyMs),
      authLatencyMs: Number(trace.authLatencyMs),
      upstreamLatencyMs: Number(trace.upstreamLatencyMs),
      timestamp: trace.timestamp.toISOString(),
      spans,
    };
  }
}
