import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import mongoose, { Connection, Model } from 'mongoose';
import { GatewayEventLog, gatewayEventLogSchema } from './schemas/gateway-event-log.schema';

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

/** After a reboot MongoDB may need longer to start than the API. */
const RETRY_MS = 30_000;

@Injectable()
export class TelemetryMongoService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(TelemetryMongoService.name);
  private connection: Connection | null = null;
  private retry?: NodeJS.Timeout;
  private stopped = false;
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

    if (!(await this.connect(uri)))
      this.logger.warn('MongoDB unavailable; telemetry stays in memory until it answers.');
  }

  /** The driver reconnects by itself, but only once it has been connected. */
  private async connect(uri: string): Promise<boolean> {
    const connection = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 2000 });
    try {
      await connection.asPromise();
      if (this.stopped) throw new Error('Shutting down');
      const model = connection.model<GatewayEventLog>(
        GatewayEventLog.name,
        gatewayEventLogSchema(Number(this.config.get('LOG_RETENTION_DAYS', 30))),
      );
      this.connection = connection;
      this.model = model;
      // Mongoose reports a failed index here as well, and without a listener that throws.
      model.on('error', () => undefined);
      // Also replaces the expiry index of an older LOG_RETENTION_DAYS.
      void model
        .syncIndexes()
        .catch((error: Error) => this.logger.warn(`MongoDB indexes failed: ${error.message}`));
      this.logger.log('Connected to MongoDB for Gateway Telemetry & Analytics');
      return true;
    } catch {
      await connection.close().catch(() => undefined);
      if (!this.stopped) {
        this.retry = setTimeout(() => void this.connect(uri), RETRY_MS);
        this.retry.unref();
      }
      return false;
    }
  }

  async onApplicationShutdown() {
    this.stopped = true;
    clearTimeout(this.retry);
    if (this.connection) {
      await this.connection.close().catch(() => undefined);
    }
  }

  /** Telemetry in MongoDB is optional: without a URI nothing is wrong. */
  isConfigured(): boolean {
    return Boolean(this.config.get<string>('MONGODB_URI'));
  }

  async ping(): Promise<boolean> {
    if (!this.isConnected()) return false;
    await this.connection!.db!.admin().ping();
    return true;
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
