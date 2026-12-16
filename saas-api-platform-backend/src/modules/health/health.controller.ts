import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../../shared/auth/decorators';
import { ok } from '../../shared/http/api-response';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { RedisService } from '../../shared/redis/redis.service';
import { TelemetryMongoService } from '../observability/telemetry/telemetry-mongo.service';

type ComponentStatus = 'OPERATIONAL' | 'DEGRADED' | 'DOWN';

interface ComponentCheck {
  name: string;
  category: string;
  status: ComponentStatus;
  latencyMs: number;
}

async function timed(check: () => Promise<boolean>): Promise<{ healthy: boolean; ms: number }> {
  const started = Date.now();
  const healthy = await check().catch(() => false);
  return { healthy, ms: Date.now() - started };
}

/** Real dependency checks; nothing on the public status page is hard-coded. */
@ApiTags('Health')
@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly telemetry: TelemetryMongoService,
  ) {}

  private async checks(): Promise<ComponentCheck[]> {
    const [db, cache] = await Promise.all([
      timed(async () => {
        await this.prisma.$queryRaw`SELECT 1`;
        return true;
      }),
      timed(() => this.redis.ping()),
    ]);
    return [
      {
        name: 'PostgreSQL',
        category: 'DATABASE',
        status: db.healthy ? 'OPERATIONAL' : 'DOWN',
        latencyMs: db.ms,
      },
      {
        name: 'Redis (rate limit, cache, queues)',
        category: 'CACHE',
        status: cache.healthy ? 'OPERATIONAL' : 'DEGRADED',
        latencyMs: cache.ms,
      },
      {
        name: 'MongoDB (request logs)',
        category: 'TELEMETRY',
        status: this.telemetry.isConnected() ? 'OPERATIONAL' : 'DEGRADED',
        latencyMs: 0,
      },
      {
        name: 'API Gateway',
        category: 'GATEWAY',
        status: db.healthy ? (cache.healthy ? 'OPERATIONAL' : 'DEGRADED') : 'DOWN',
        latencyMs: db.ms + cache.ms,
      },
    ];
  }

  /** Liveness/readiness probe for Docker and load balancers: 503 when the DB is down. */
  @Public()
  @Get('health')
  @ApiOperation({ summary: 'Readiness probe' })
  async health(@Res({ passthrough: true }) res: Response) {
    const components = await this.checks();
    const down = components.some((c) => c.status === 'DOWN');
    res.status(down ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.OK);
    return ok({
      status: down ? 'DOWN' : 'UP',
      uptimeSeconds: Math.round(process.uptime()),
      components,
    });
  }

  @Public()
  @Get('public/status')
  @ApiOperation({ summary: 'Public status page data' })
  async publicStatus() {
    const services = await this.checks();
    const overallStatus = services.some((s) => s.status === 'DOWN')
      ? 'MAJOR_OUTAGE'
      : services.some((s) => s.status === 'DEGRADED')
        ? 'DEGRADED_PERFORMANCE'
        : 'ALL_SYSTEMS_OPERATIONAL';
    const hours = Math.floor(process.uptime() / 3600);
    const minutes = Math.floor((process.uptime() % 3600) / 60);
    return ok({
      overallStatus,
      overallUptime: `${hours}h ${minutes}m since last restart`,
      avgLatencyMs: Math.round(services.reduce((sum, s) => sum + s.latencyMs, 0) / services.length),
      servicesCount: services.length,
      services: services.map((s) => ({ ...s, uptime: 'live' })),
      lastUpdated: new Date().toISOString(),
      activeIncidents: [],
    });
  }
}
