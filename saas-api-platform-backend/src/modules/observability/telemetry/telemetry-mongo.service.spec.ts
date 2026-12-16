import { ConfigService } from '@nestjs/config';
import { TelemetryMongoService } from './telemetry-mongo.service';

describe('TelemetryMongoService (aggregation pipeline)', () => {
  it('records gateway events and computes endpoint & status aggregations', async () => {
    process.env.NODE_ENV = 'test';
    const service = new TelemetryMongoService(new ConfigService());

    await service.recordEvent({
      userId: 'u1',
      userEmail: 'dev@saas-platform.com',
      endpoint: '/api/v1/business/tax-lookup',
      statusCode: 200,
      latencyMs: 20,
    });
    await service.recordEvent({
      userId: 'u1',
      userEmail: 'dev@saas-platform.com',
      endpoint: '/api/v1/business/tax-lookup',
      statusCode: 429,
      latencyMs: 10,
    });

    const summary = await service.getAggregationSummary();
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
});
