import { PrismaService } from '../../../shared/prisma/prisma.service';
import { AnalyticsService } from './analytics.service';

function trace(overrides: Record<string, unknown>) {
  return {
    traceId: 'tr-1',
    spanId: 'span-1',
    endpoint: '/fx/rates',
    httpMethod: 'GET',
    httpStatus: 200,
    durationMs: BigInt(100),
    authLatencyMs: BigInt(10),
    gatewayLatencyMs: BigInt(15),
    upstreamLatencyMs: BigInt(75),
    timestamp: new Date('2026-12-01T08:00:00Z'),
    ...overrides,
  };
}

function serviceWith(found: ReturnType<typeof trace> | null) {
  const prisma = { requestTrace: { findFirst: jest.fn().mockResolvedValue(found) } };
  return { service: new AnalyticsService(prisma as unknown as PrismaService), prisma };
}

describe('AnalyticsService.waterfall', () => {
  it('only finds traces of the caller organization', async () => {
    const { service, prisma } = serviceWith(null);
    await expect(service.waterfall('org-1', 'tr-1')).resolves.toBeNull();
    expect(prisma.requestTrace.findFirst).toHaveBeenCalledWith({
      where: { traceId: 'tr-1', organizationId: 'org-1' },
    });
  });

  it('lays the stages out in pipeline order with proportional widths', async () => {
    const { service } = serviceWith(trace({}));
    const result = await service.waterfall('org-1', 'tr-1');
    expect(
      result?.spans.map((s) => [s.name, s.durationMs, s.offsetPercent, s.widthPercent]),
    ).toEqual([
      ['Định tuyến, tường lửa IP, API key', 10, 0, 10],
      ['Rate limit, cache, circuit breaker', 15, 10, 15],
      ['Upstream', 75, 25, 75],
    ]);
    expect(result?.spans.every((s) => s.status === 'OK')).toBe(true);
  });

  it.each([
    [
      401,
      { authLatencyMs: BigInt(100), gatewayLatencyMs: BigInt(0), upstreamLatencyMs: BigInt(0) },
      0,
    ],
    [
      403,
      { authLatencyMs: BigInt(100), gatewayLatencyMs: BigInt(0), upstreamLatencyMs: BigInt(0) },
      0,
    ],
    [429, { gatewayLatencyMs: BigInt(90), upstreamLatencyMs: BigInt(0) }, 1],
    // An open circuit has no time after the auth stage, yet it is the limits stage that refused.
    [503, { gatewayLatencyMs: BigInt(0), upstreamLatencyMs: BigInt(0) }, 1],
    [502, {}, 2],
  ])('marks a %s on the stage that rejected it', async (status, latencies, failedIndex) => {
    const { service } = serviceWith(trace({ httpStatus: status, ...latencies }));
    const result = await service.waterfall('org-1', 'tr-1');
    expect(result?.spans.map((s) => s.status)).toEqual(
      [0, 1, 2].map((i) => (i === failedIndex ? 'ERROR' : 'OK')),
    );
  });

  it('returns numbers, not BigInt, so the response serializes', async () => {
    const { service } = serviceWith(trace({}));
    const result = await service.waterfall('org-1', 'tr-1');
    expect(() => JSON.stringify(result)).not.toThrow();
    expect(result).toMatchObject({ totalDurationMs: 100, upstreamLatencyMs: 75 });
  });
});
