import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { BackgroundTasks } from '../../../shared/background/background-tasks.service';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { RedisService } from '../../../shared/redis/redis.service';
import { TelemetryMongoService } from '../../observability/telemetry/telemetry-mongo.service';
import { ProxyTrace } from './proxy.service';

/** Size of request_traces.endpoint. */
const MAX_ENDPOINT = 255;

export interface CompletedRequest {
  trace: ProxyTrace;
  requestId: string;
  orgSlug: string;
  apiSlug: string;
  method: string;
  status: number;
  clientIp: string;
  finishedAt: number;
}

/**
 * Successful gateway responses require a durable usage intent before delivery.
 * Analytics, telemetry and live dashboard events remain best-effort after finish.
 */
@Injectable()
export class UsageRecorder {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly telemetry: TelemetryMongoService,
    private readonly realtime: RealtimeGateway,
    private readonly background: BackgroundTasks,
  ) {}

  // Persist an intent before sending a successful response. If its outcome is never
  // written, UsageReconciler closes it as not billed.
  async prepare(requestId: string, trace: ProxyTrace, status: number, cached: boolean) {
    if (!trace.organizationId || !trace.upstreamApiId || status < 200 || status >= 300)
      return false;
    await this.prisma.usageEvent.create({
      data: {
        requestId,
        organizationId: trace.organizationId,
        upstreamApiId: trace.upstreamApiId,
        occurredAt: new Date(trace.startedAt),
        httpStatus: status,
        cached,
      },
    });
    return true;
  }
  complete(requestId: string, completed: boolean) {
    this.background.run(
      `Unresolved usage event ${requestId}`,
      this.prisma.usageEvent.updateMany({
        where: { requestId, state: 'PENDING' },
        data: { state: completed ? 'DELIVERED' : 'ABORTED' },
      }),
    );
  }

  record(done: CompletedRequest): void {
    const { trace } = done;
    if (!trace.organizationId) return; // unknown route: nothing tenant-scoped to record

    const totalMs = Math.max(0, done.finishedAt - trace.startedAt);
    const preUpstream = trace.preUpstreamMs ?? totalMs;
    // No authMs means the request was rejected during routing, the firewall or
    // the key check: all of its time belongs to that first stage.
    const authMs = trace.authMs ?? preUpstream;
    const gatewayMs = Math.max(0, preUpstream - authMs);
    const upstreamMs = trace.preUpstreamMs === undefined ? 0 : Math.max(0, totalMs - preUpstream);
    const full = `/${done.apiSlug}${trace.path ?? ''}`;
    const endpoint = full.length > MAX_ENDPOINT ? `${full.slice(0, MAX_ENDPOINT - 1)}…` : full;

    this.background.run(
      'Trace not stored',
      this.prisma.requestTrace.create({
        data: {
          traceId: done.requestId,
          spanId: randomUUID().slice(0, 16),
          serviceName: 'gateway',
          organizationId: trace.organizationId,
          upstreamApiId: trace.upstreamApiId,
          apiKeyId: trace.apiKeyId,
          clientIp: done.clientIp,
          endpoint,
          httpMethod: done.method,
          httpStatus: done.status,
          durationMs: BigInt(totalMs),
          gatewayLatencyMs: BigInt(gatewayMs),
          authLatencyMs: BigInt(authMs),
          upstreamLatencyMs: BigInt(upstreamMs),
        },
      }),
    );

    this.background.run(
      'Telemetry not stored',
      this.telemetry.recordEvent({
        organizationId: trace.organizationId,
        upstreamApiId: trace.upstreamApiId,
        apiKeyId: trace.apiKeyId,
        endpoint,
        method: done.method,
        statusCode: done.status,
        latencyMs: totalMs,
        clientIp: done.clientIp,
      }),
    );

    this.realtime.emitGatewayLog(trace.organizationId, {
      id: done.requestId,
      timestamp: new Date(done.finishedAt).toISOString(),
      level: done.status >= 500 ? 'ERROR' : done.status >= 400 ? 'WARN' : 'INFO',
      method: done.method,
      path: endpoint,
      status: done.status,
      latencyMs: totalMs,
      ip: done.clientIp,
      api: done.apiSlug,
      organization: done.orgSlug,
    });

    if (trace.apiKeyId) {
      this.background.run('lastUsedAt not updated', this.touchApiKey(trace.apiKeyId));
    }
    if (trace.firewallRuleId) {
      this.background.run(
        'Firewall hit not counted',
        this.prisma.ipFirewallRule.update({
          where: { id: trace.firewallRuleId },
          data: { blockedHits: { increment: 1 } },
        }),
      );
    }
  }

  /** `last_used_at` is written at most once a minute per key, not on every request. */
  private async touchApiKey(apiKeyId: string): Promise<void> {
    const marker = `gw:lastused:${apiKeyId}`;
    if (await this.redis.get(marker)) return;
    await this.redis.set(marker, '1', 60);
    await this.prisma.apiKey.update({
      where: { id: apiKeyId },
      data: { lastUsedAt: new Date() },
    });
  }
}
