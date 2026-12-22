import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import mongoose, { Connection, Model } from 'mongoose';
import { GatewayEventLog, GatewayEventLogSchema } from './schemas/gateway-event-log.schema';

export interface TelemetryEventInput {
  organizationId: string;
  upstreamApiId?: string;
  apiKeyId?: string;
  endpoint: string;
  method?: string;
  statusCode: number;
  latencyMs: number;
  clientIp?: string;
}

@Injectable()
export class TelemetryMongoService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(TelemetryMongoService.name);
  private connection: Connection | null = null;
  private model: Model<GatewayEventLog> | null = null;
  private readonly memoryEvents: Array<TelemetryEventInput & { createdAt: Date }> = [];

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const uri = this.config.get<string>('MONGODB_URI');
    if (!uri) {
      this.logger.warn(
        'MONGODB_URI not configured; telemetry uses in-memory aggregation fallback.',
      );
      return;
    }

    try {
      this.connection = await mongoose
        .createConnection(uri, { serverSelectionTimeoutMS: 2000 })
        .asPromise();
      this.model = this.connection.model<GatewayEventLog>(
        GatewayEventLog.name,
        GatewayEventLogSchema,
      );
      this.logger.log('Connected to MongoDB for Gateway Telemetry & Analytics');
    } catch {
      this.connection = null;
      this.model = null;
      this.logger.warn('MongoDB unavailable; telemetry uses in-memory aggregation fallback.');
    }
  }

  async onApplicationShutdown() {
    if (this.connection) {
      await this.connection.close().catch(() => undefined);
    }
  }

  /** Whether events are persisted in MongoDB (true) or the in-memory fallback (false). */
  isConnected(): boolean {
    return this.model !== null && this.connection?.readyState === 1;
  }

  async recordEvent(event: TelemetryEventInput): Promise<void> {
    if (this.model) {
      await this.model
        .create({
          ...event,
          method: event.method || 'POST',
          clientIp: event.clientIp || '127.0.0.1',
        })
        .catch(() => undefined);
      return;
    }

    this.memoryEvents.push({
      ...event,
      method: event.method || 'POST',
      clientIp: event.clientIp || '127.0.0.1',
      createdAt: new Date(),
    });
    if (this.memoryEvents.length > 500) {
      this.memoryEvents.shift();
    }
  }

  async getAggregationSummary(organizationId: string) {
    if (this.model) {
      const [byEndpoint, byStatus] = await Promise.all([
        this.model.aggregate([
          { $match: { organizationId } },
          {
            $group: {
              _id: '$endpoint',
              totalCalls: { $sum: 1 },
              avgLatencyMs: { $avg: '$latencyMs' },
              errorCount: {
                $sum: { $cond: [{ $gte: ['$statusCode', 400] }, 1, 0] },
              },
            },
          },
          { $sort: { totalCalls: -1 } },
          { $limit: 10 },
        ]),
        this.model.aggregate([
          { $match: { organizationId } },
          { $group: { _id: '$statusCode', count: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ]),
      ]);

      return {
        storage: 'mongodb',
        byEndpoint: byEndpoint.map((row) => ({
          endpoint: row._id,
          totalCalls: row.totalCalls,
          avgLatencyMs: Math.round(row.avgLatencyMs || 0),
          errorCount: row.errorCount,
        })),
        byStatus: byStatus.map((row) => ({
          statusCode: row._id,
          count: row.count,
        })),
      };
    }

    const endpointMap = new Map<
      string,
      { totalCalls: number; latencySum: number; errorCount: number }
    >();
    const statusMap = new Map<number, number>();

    for (const ev of this.memoryEvents.filter((e) => e.organizationId === organizationId)) {
      const ep = endpointMap.get(ev.endpoint) || {
        totalCalls: 0,
        latencySum: 0,
        errorCount: 0,
      };
      ep.totalCalls += 1;
      ep.latencySum += ev.latencyMs;
      if (ev.statusCode >= 400) ep.errorCount += 1;
      endpointMap.set(ev.endpoint, ep);

      statusMap.set(ev.statusCode, (statusMap.get(ev.statusCode) || 0) + 1);
    }

    return {
      storage: 'memory-fallback',
      byEndpoint: Array.from(endpointMap.entries())
        .map(([endpoint, v]) => ({
          endpoint,
          totalCalls: v.totalCalls,
          avgLatencyMs: Math.round(v.latencySum / Math.max(1, v.totalCalls)),
          errorCount: v.errorCount,
        }))
        .sort((a, b) => b.totalCalls - a.totalCalls)
        .slice(0, 10),
      byStatus: Array.from(statusMap.entries())
        .map(([statusCode, count]) => ({ statusCode, count }))
        .sort((a, b) => a.statusCode - b.statusCode),
    };
  }
}
