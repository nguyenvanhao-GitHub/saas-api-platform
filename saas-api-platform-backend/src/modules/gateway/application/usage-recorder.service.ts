import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { RedisService } from '../../../shared/redis/redis.service';
import { TelemetryMongoService } from '../../observability/telemetry/telemetry-mongo.service';
import { ProxyTrace } from './proxy.service';

export interface CompletedRequest {
  trace: ProxyTrace;
  requestId: string;
  apiSlug: string;
  method: string;
  status: number;
  clientIp: string;
  finishedAt: number;
}

/**
 * Records what happened to each proxied request: a trace row in PostgreSQL
 * (analytics, billing later), a raw event in MongoDB, and a live event for the
 * dashboard. Runs after the response is sent and never throws, so a slow or
 * failing store cannot affect gateway latency or availability.
 */
@Injectable()
export class UsageRecorder {
  private readonly logger = new Logger(UsageRecorder.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly telemetry: TelemetryMongoService,
    private readonly realtime: RealtimeGateway,
  ) {}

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
    const endpoint = `/${done.apiSlug}${trace.path ?? ''}`;

    this.prisma.requestTrace
      .create({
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
      })
      .catch((error: Error) => this.logger.warn(`Trace not stored: ${error.message}`));

    this.telemetry
      .recordEvent({
        organizationId: trace.organizationId,
        upstreamApiId: trace.upstreamApiId,
        apiKeyId: trace.apiKeyId,
        endpoint,
        method: done.method,
        statusCode: done.status,
        latencyMs: totalMs,
        clientIp: done.clientIp,
      })
      .catch((error: Error) => this.logger.warn(`Telemetry not stored: ${error.message}`));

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
    });

    if (trace.apiKeyId) void this.touchApiKey(trace.apiKeyId);
    if (trace.firewallRuleId) {
      this.prisma.ipFirewallRule
        .update({ where: { id: trace.firewallRuleId }, data: { blockedHits: { increment: 1 } } })
        .catch((error: Error) => this.logger.warn(`Firewall hit not counted: ${error.message}`));
    }
  }

  /** `last_used_at` is written at most once a minute per key, not on every request. */
  private async touchApiKey(apiKeyId: string): Promise<void> {
    const marker = `gw:lastused:${apiKeyId}`;
    if (await this.redis.get(marker)) return;
    await this.redis.set(marker, '1', 60);
    await this.prisma.apiKey
      .update({ where: { id: apiKeyId }, data: { lastUsedAt: new Date() } })
      .catch((error: Error) => this.logger.warn(`lastUsedAt not updated: ${error.message}`));
  }
}
