import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../../shared/auth/decorators';
import { ok } from '../../shared/http/api-response';
import { ApiOkEnvelope } from '../../shared/http/openapi';
import { PrismaService } from '../../shared/prisma/prisma.service';
import { RedisService } from '../../shared/redis/redis.service';
import { TelemetryMongoService } from '../observability/telemetry/telemetry-mongo.service';
import {
  LivenessResponse,
  OverallStatus,
  PublicStatusResponse,
  ReadinessResponse,
  ServiceStatusResponse,
} from './health.responses';

type ComponentCheck = ServiceStatusResponse;

async function timed(check: () => Promise<boolean>): Promise<{ healthy: boolean; ms: number }> {
  const started = Date.now();
  let timer: NodeJS.Timeout | undefined;
  const deadline = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), 1500);
  });
  try {
    const healthy = await Promise.race([check(), deadline]);
    return { healthy, ms: Date.now() - started };
  } catch {
    return { healthy: false, ms: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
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
    const [db, cache, logs] = await Promise.all([
      timed(async () => {
        await this.prisma.$queryRaw`SELECT 1`;
        return true;
      }),
      timed(() => this.redis.ping()),
      timed(() => this.telemetry.ping()),
    ]);
    // In production no call passes without the rate limiter, and that needs Redis.
    const withoutRedis = process.env.NODE_ENV === 'production' ? 'DOWN' : 'DEGRADED';
    return [
      {
        name: 'PostgreSQL',
        category: 'DATABASE',
        status: db.healthy ? 'OPERATIONAL' : 'DOWN',
        latencyMs: db.ms,
      },
      {
        name: 'Redis (rate limit, cache, sessions)',
        category: 'CACHE',
        status: cache.healthy ? 'OPERATIONAL' : 'DEGRADED',
        latencyMs: cache.ms,
      },
      ...(this.telemetry.isConfigured()
        ? [
            {
              name: 'MongoDB (request logs)',
              category: 'TELEMETRY',
              status: logs.healthy ? ('OPERATIONAL' as const) : ('DEGRADED' as const),
              latencyMs: logs.ms,
            },
          ]
        : []),
      {
        name: 'API Gateway',
        category: 'GATEWAY',
        status: !db.healthy ? 'DOWN' : cache.healthy ? 'OPERATIONAL' : withoutRedis,
        // Not measured itself: it can answer once both of these have.
        latencyMs: Math.max(db.ms, cache.ms),
      },
    ];
  }

  @Public()
  @Get('live')
  @ApiOperation({ summary: 'Whether the process answers at all' })
  @ApiOkEnvelope(LivenessResponse)
  live() {
    return ok({ status: 'UP' });
  }

  /** Readiness for Docker and load balancers. Requires PostgreSQL and Redis. */
  @Public()
  @Get('health')
  @ApiOperation({ summary: 'Whether PostgreSQL and Redis answer too; 503 if not' })
  @ApiOkEnvelope(ReadinessResponse)
  @ApiOkEnvelope(ReadinessResponse, { status: 503 })
  async health(@Res({ passthrough: true }) res: Response) {
    const components = await this.checks();
    const down = components.some(
      (c) => c.status === 'DOWN' || (c.category === 'CACHE' && c.status === 'DEGRADED'),
    );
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
  @ApiOkEnvelope(PublicStatusResponse)
  async publicStatus() {
    const services = await this.checks();
    const overallStatus: OverallStatus = services.some((s) => s.status === 'DOWN')
      ? 'MAJOR_OUTAGE'
      : services.some((s) => s.status === 'DEGRADED')
        ? 'DEGRADED_PERFORMANCE'
        : 'ALL_SYSTEMS_OPERATIONAL';
    const measured = services.filter((s) => s.category !== 'GATEWAY');
    const uptimeSeconds = Math.round(process.uptime());
    const hours = Math.floor(uptimeSeconds / 3600);
    const minutes = Math.floor((uptimeSeconds % 3600) / 60);
    const body: PublicStatusResponse = {
      overallStatus,
      uptimeSeconds,
      overallUptime: `${hours}h ${minutes}m since last restart`,
      avgLatencyMs: Math.round(measured.reduce((sum, s) => sum + s.latencyMs, 0) / measured.length),
      servicesCount: services.length,
      services,
      lastUpdated: new Date().toISOString(),
    };
    return ok(body);
  }
}
