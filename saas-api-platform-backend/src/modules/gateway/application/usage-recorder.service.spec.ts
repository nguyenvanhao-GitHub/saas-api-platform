import { Logger } from '@nestjs/common';
import { BackgroundTasks } from '../../../shared/background/background-tasks.service';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import { RedisService } from '../../../shared/redis/redis.service';
import { TelemetryMongoService } from '../../observability/telemetry/telemetry-mongo.service';
import { CompletedRequest, UsageRecorder } from './usage-recorder.service';

const flush = () => new Promise((resolve) => setImmediate(resolve));

function setup(options: { traceFails?: boolean; lastUsedMarker?: string | null } = {}) {
  const prisma = {
    usageEvent: {
      create: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    requestTrace: {
      create: jest.fn(() =>
        options.traceFails ? Promise.reject(new Error('db down')) : Promise.resolve({}),
      ),
    },
    apiKey: { update: jest.fn().mockResolvedValue({}) },
    ipFirewallRule: { update: jest.fn().mockResolvedValue({}) },
  };
  const redis = {
    get: jest.fn().mockResolvedValue(options.lastUsedMarker ?? null),
    set: jest.fn().mockResolvedValue(undefined),
  };
  const telemetry = { recordEvent: jest.fn().mockResolvedValue(undefined) };
  const realtime = { emitGatewayLog: jest.fn() };
  const recorder = new UsageRecorder(
    prisma as unknown as PrismaService,
    redis as unknown as RedisService,
    telemetry as unknown as TelemetryMongoService,
    realtime as unknown as RealtimeGateway,
    new BackgroundTasks(),
  );
  return { recorder, prisma, redis, telemetry, realtime };
}

function completed(trace: Partial<CompletedRequest['trace']>, status = 200): CompletedRequest {
  return {
    trace: { startedAt: 1_000, organizationId: 'org-1', upstreamApiId: 'api-1', ...trace },
    requestId: 'req-1',
    orgSlug: 'acme',
    apiSlug: 'fx',
    method: 'GET',
    status,
    clientIp: '203.0.113.7',
    finishedAt: 1_100,
  };
}

function storedLatencies(prisma: ReturnType<typeof setup>['prisma']) {
  const data = (
    prisma.requestTrace.create.mock.calls[0] as unknown as [{ data: Record<string, unknown> }]
  )[0].data;
  return {
    total: Number(data.durationMs),
    auth: Number(data.authLatencyMs),
    limits: Number(data.gatewayLatencyMs),
    upstream: Number(data.upstreamLatencyMs),
    endpoint: data.endpoint,
    status: data.httpStatus,
  };
}

describe('UsageRecorder', () => {
  beforeAll(() => jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined));

  it('splits a served request into auth, limits and upstream time', () => {
    const { recorder, prisma } = setup();
    recorder.record(
      completed({ apiKeyId: 'key-1', authMs: 10, preUpstreamMs: 25, path: '/rates' }),
    );
    expect(storedLatencies(prisma)).toEqual({
      total: 100,
      auth: 10,
      limits: 15,
      upstream: 75,
      endpoint: '/fx/rates',
      status: 200,
    });
  });

  it('shortens a path that does not fit the column instead of losing the trace', () => {
    const { recorder, prisma } = setup();
    recorder.record(completed({ path: `/${'a'.repeat(400)}` }));
    const { endpoint } = storedLatencies(prisma);
    expect(endpoint).toHaveLength(255);
    expect(endpoint).toMatch(/^\/fx\/a+…$/);
  });

  it('puts all the time of a request rejected at the key check on the first stage', () => {
    const { recorder, prisma } = setup();
    recorder.record(completed({}, 401));
    expect(storedLatencies(prisma)).toMatchObject({
      total: 100,
      auth: 100,
      limits: 0,
      upstream: 0,
    });
  });

  it('records no upstream time for a request stopped by the rate limit', () => {
    const { recorder, prisma } = setup();
    recorder.record(completed({ apiKeyId: 'key-1', authMs: 10 }, 429));
    expect(storedLatencies(prisma)).toMatchObject({ auth: 10, limits: 90, upstream: 0 });
  });

  it('skips requests that matched no route: there is no tenant to record them for', () => {
    const { recorder, prisma, realtime } = setup();
    recorder.record(completed({ organizationId: undefined }, 404));
    expect(prisma.requestTrace.create).not.toHaveBeenCalled();
    expect(realtime.emitGatewayLog).not.toHaveBeenCalled();
  });

  it('streams a live log line with a level that follows the status', () => {
    const { recorder, realtime } = setup();
    recorder.record(completed({}, 503));
    expect(realtime.emitGatewayLog).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ level: 'ERROR', status: 503, api: 'fx' }),
    );
  });

  it('counts a firewall hit on the rule that blocked the request', () => {
    const { recorder, prisma } = setup();
    recorder.record(completed({ firewallRuleId: 'rule-9' }, 403));
    expect(prisma.ipFirewallRule.update).toHaveBeenCalledWith({
      where: { id: 'rule-9' },
      data: { blockedHits: { increment: 1 } },
    });
  });

  it('survives Redis dropping the connection while a request is recorded', async () => {
    const unheard = jest.fn();
    process.once('unhandledRejection', unheard);
    const { recorder, redis } = setup();
    redis.get.mockRejectedValue(new Error('Connection is closed.'));
    recorder.record(completed({ apiKeyId: 'key-1' }));
    await flush();
    await flush();
    process.removeListener('unhandledRejection', unheard);
    expect(unheard).not.toHaveBeenCalled();
    expect(Logger.prototype.error).toHaveBeenCalledWith(expect.stringContaining('lastUsedAt'));
  });

  it('updates last_used_at at most once a minute per key', async () => {
    const fresh = setup();
    fresh.recorder.record(completed({ apiKeyId: 'key-1' }));
    await flush();
    expect(fresh.redis.set).toHaveBeenCalledWith('gw:lastused:key-1', '1', 60);
    expect(fresh.prisma.apiKey.update).toHaveBeenCalled();

    const recent = setup({ lastUsedMarker: '1' });
    recent.recorder.record(completed({ apiKeyId: 'key-1' }));
    await flush();
    expect(recent.prisma.apiKey.update).not.toHaveBeenCalled();
  });

  it('never throws when a store is down', async () => {
    const { recorder } = setup({ traceFails: true });
    expect(() => recorder.record(completed({}))).not.toThrow();
    await flush();
  });
});

describe('usage ledger', () => {
  it.each([200, 201, 204, 299, 300, 401, 429, 502, 504])(
    'reserves only successful usage for %s',
    async (status) => {
      const { recorder, prisma } = setup();
      const billable = status >= 200 && status < 300;
      expect(await recorder.prepare('request', completed({}).trace, status, true)).toBe(billable);
      expect(prisma.usageEvent.create).toHaveBeenCalledTimes(billable ? 1 : 0);
    },
  );
  it.each([true, false])(
    'finalizes a pending event exactly once on finish or abort (%s)',
    (finished) => {
      const { recorder, prisma } = setup();
      recorder.complete('request', finished);
      expect(prisma.usageEvent.updateMany).toHaveBeenCalledWith({
        where: { requestId: 'request', state: 'PENDING' },
        data: { state: finished ? 'DELIVERED' : 'ABORTED' },
      });
    },
  );
});
