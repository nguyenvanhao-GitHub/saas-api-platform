import { PrismaService } from '../../shared/prisma/prisma.service';
import { RedisService } from '../../shared/redis/redis.service';
import { TelemetryMongoService } from '../observability/telemetry/telemetry-mongo.service';
import { HealthController } from './health.controller';

const never = () => new Promise<boolean>(() => undefined);

function status(parts: { db?: boolean; redis?: boolean; mongo?: boolean | 'off' }) {
  const { db = true, redis = true, mongo = true } = parts;
  const controller = new HealthController(
    {
      $queryRaw: () => (db ? Promise.resolve([]) : Promise.reject(new Error('refused'))),
    } as unknown as PrismaService,
    { ping: () => Promise.resolve(redis) } as unknown as RedisService,
    {
      isConfigured: () => mongo !== 'off',
      ping: () => Promise.resolve(mongo === true),
    } as unknown as TelemetryMongoService,
  );
  return controller.publicStatus().then((response) => response.data);
}

describe('Public status', () => {
  const environment = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = environment;
    jest.useRealTimers();
  });

  it('is operational without MongoDB when none is configured', async () => {
    const { overallStatus, services } = await status({ mongo: 'off' });
    expect(overallStatus).toBe('ALL_SYSTEMS_OPERATIONAL');
    expect(services.map((service) => service.category)).toEqual(['DATABASE', 'CACHE', 'GATEWAY']);
  });

  it('is degraded when a configured MongoDB does not answer', async () => {
    expect((await status({ mongo: false })).overallStatus).toBe('DEGRADED_PERFORMANCE');
  });

  it('reports an outage in production when Redis is down, because every call is refused', async () => {
    expect((await status({ redis: false })).overallStatus).toBe('DEGRADED_PERFORMANCE');
    process.env.NODE_ENV = 'production';
    const { overallStatus, services } = await status({ redis: false });
    expect(overallStatus).toBe('MAJOR_OUTAGE');
    expect(services.find((service) => service.category === 'GATEWAY')?.status).toBe('DOWN');
  });

  it('reports an outage without PostgreSQL', async () => {
    expect((await status({ db: false })).overallStatus).toBe('MAJOR_OUTAGE');
  });

  it('does not wait longer than the check allows', async () => {
    jest.useFakeTimers();
    const controller = new HealthController(
      { $queryRaw: () => Promise.resolve([]) } as unknown as PrismaService,
      { ping: never } as unknown as RedisService,
      { isConfigured: () => false, ping: never } as unknown as TelemetryMongoService,
    );
    const pending = controller.publicStatus();
    await jest.advanceTimersByTimeAsync(1500);
    expect((await pending).data.overallStatus).toBe('DEGRADED_PERFORMANCE');
  });
});
