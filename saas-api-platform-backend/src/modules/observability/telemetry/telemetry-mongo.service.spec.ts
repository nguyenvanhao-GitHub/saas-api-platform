import { ConfigService } from '@nestjs/config';
import mongoose, { Connection } from 'mongoose';
import { TelemetryMongoService } from './telemetry-mongo.service';

describe('TelemetryMongoService (aggregation pipeline)', () => {
  it('records gateway events and computes endpoint & status aggregations', async () => {
    process.env.NODE_ENV = 'test';
    const service = new TelemetryMongoService(new ConfigService());

    await service.recordEvent({
      organizationId: 'org-1',
      endpoint: '/api/v1/business/tax-lookup',
      statusCode: 200,
      latencyMs: 20,
    });
    await service.recordEvent({
      organizationId: 'org-1',
      endpoint: '/api/v1/business/tax-lookup',
      statusCode: 429,
      latencyMs: 10,
    });

    const summary = await service.getAggregationSummary('org-1');
    expect(summary.byEndpoint).toHaveLength(1);
    expect(summary.byEndpoint[0]).toEqual({
      endpoint: '/api/v1/business/tax-lookup',
      totalCalls: 2,
      avgLatencyMs: 15,
      errorCount: 1,
    });
    expect(summary.byStatus).toEqual([
      { statusCode: 200, count: 1 },
      { statusCode: 429, count: 1 },
    ]);
  });

  it('has MongoDB delete events after LOG_RETENTION_DAYS', async () => {
    const model = { on: jest.fn(), syncIndexes: jest.fn().mockResolvedValue([]) };
    const connection = {
      asPromise: jest.fn().mockResolvedValue(undefined),
      close: jest.fn().mockResolvedValue(undefined),
      model: jest.fn().mockReturnValue(model),
    };
    jest.spyOn(mongoose, 'createConnection').mockReturnValue(connection as unknown as Connection);
    const settings = { MONGODB_URI: 'mongodb://mongo/telemetry', LOG_RETENTION_DAYS: 60 };
    const service = new TelemetryMongoService(new ConfigService(settings));
    await service.onModuleInit();

    const schema = connection.model.mock.calls[0][1];
    expect(schema.indexes()).toContainEqual([
      { createdAt: 1 },
      expect.objectContaining({ expireAfterSeconds: 60 * 24 * 3600 }),
    ]);
    expect(model.syncIndexes).toHaveBeenCalledTimes(1);
    await service.onApplicationShutdown();
  });
});
