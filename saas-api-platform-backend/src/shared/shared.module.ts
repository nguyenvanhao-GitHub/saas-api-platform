import {
  BeforeApplicationShutdown,
  Global,
  Logger,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { PassportModule } from '@nestjs/passport';
import { AuditService } from './audit/audit.service';
import { JwtStrategy } from './auth/jwt.strategy';
import { BackgroundTasks } from './background/background-tasks.service';
import { I18nService } from './i18n/i18n.service';
import { PrismaService } from './prisma/prisma.service';
import { NotifierService } from './realtime/notifier.service';
import { RealtimeGateway } from './realtime/realtime.gateway';
import { CacheRedisService, RedisService } from './redis/redis.service';

/** Together below the 30 s that docker-compose.prod.yml gives the container to stop. */
const REQUESTS_MS = 15_000;
const STORAGE_MS = 5_000;

/** Gives up after `ms`: a shutdown that hangs gets killed, and skips everything after it. */
async function within(ms: number, name: string, work: Promise<unknown>): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      new Logger('Shutdown').warn(`${name} did not finish within ${ms} ms`);
      resolve();
    }, ms);
  });
  await Promise.race([work, late]);
  clearTimeout(timer);
}

/**
 * Cross-cutting infrastructure available to every feature module.
 * Feature modules never import each other's internals; they depend on this
 * module and on the public providers another module chooses to export.
 */
@Global()
@Module({
  imports: [PassportModule],
  providers: [
    PrismaService,
    RedisService,
    {
      provide: CacheRedisService,
      inject: [ConfigService, RedisService],
      useFactory: (config: ConfigService, main: RedisService) =>
        config.get('REDIS_CACHE_HOST') ? new CacheRedisService(config) : main,
    },
    RealtimeGateway,
    NotifierService,
    I18nService,
    AuditService,
    JwtStrategy,
    BackgroundTasks,
  ],
  exports: [
    PrismaService,
    RedisService,
    CacheRedisService,
    RealtimeGateway,
    NotifierService,
    I18nService,
    AuditService,
    BackgroundTasks,
  ],
})
export class SharedModule implements BeforeApplicationShutdown, OnApplicationShutdown {
  constructor(
    private readonly http: HttpAdapterHost,
    private readonly background: BackgroundTasks,
    private readonly redis: RedisService,
    private readonly cache: CacheRedisService,
    private readonly prisma: PrismaService,
  ) {}

  /** Nest now stops listening and waits for the requests under way, but not forever. */
  beforeApplicationShutdown(): void {
    const server = this.http.httpAdapter?.getHttpServer();
    setTimeout(() => server?.closeAllConnections?.(), REQUESTS_MS).unref();
  }

  /**
   * Runs after the last request was answered. The connections close last: closing them
   * while something still writes loses that write, and can hang or crash the process.
   */
  async onApplicationShutdown(): Promise<void> {
    await within(STORAGE_MS, 'Background work', this.background.drain());
    await within(
      STORAGE_MS,
      'Closing Redis and PostgreSQL',
      Promise.all([this.redis.close(), this.cache.close(), this.prisma.$disconnect()]),
    );
  }
}
