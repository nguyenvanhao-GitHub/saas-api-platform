import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisCacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisCacheService.name);
  private client: Redis | null = null;
  private isRedisReady = false;
  private readonly memoryFallback = new Map<
    string,
    { value: string; expiresAt: number }
  >();
  private readonly defaultTtl: number;

  constructor(private readonly config: ConfigService) {
    this.defaultTtl = Number(config.get<string>('REDIS_TTL_SECONDS', '120'));
  }

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') {
      return;
    }

    const host = this.config.get<string>('REDIS_HOST', 'localhost');
    const port = Number(this.config.get<string>('REDIS_PORT', '6379'));

    this.client = new Redis({
      host,
      port,
      maxRetriesPerRequest: 1,
      retryStrategy: (times) => (times > 3 ? null : times * 200),
      lazyConnect: true,
    });

    this.client.on('ready', () => {
      this.isRedisReady = true;
      this.logger.log(`Connected to Redis at ${host}:${port}`);
    });

    this.client.on('error', () => {
      this.isRedisReady = false;
    });

    this.client.connect().catch(() => {
      this.isRedisReady = false;
      this.logger.warn('Redis unavailable, falling back to in-memory cache.');
    });
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
  }

  async get<T>(key: string): Promise<T | null> {
    if (this.client && this.isRedisReady) {
      const raw = await this.client.get(key);
      return raw ? (JSON.parse(raw) as T) : null;
    }

    const cached = this.memoryFallback.get(key);
    if (!cached) return null;
    if (Date.now() > cached.expiresAt) {
      this.memoryFallback.delete(key);
      return null;
    }
    return JSON.parse(cached.value) as T;
  }

  async set(
    key: string,
    value: unknown,
    ttlSeconds = this.defaultTtl,
  ): Promise<void> {
    const serialized = JSON.stringify(value);
    if (this.client && this.isRedisReady) {
      await this.client.set(key, serialized, 'EX', ttlSeconds);
      return;
    }

    this.memoryFallback.set(key, {
      value: serialized,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  async delByPrefix(prefix: string): Promise<void> {
    if (this.client && this.isRedisReady) {
      const keys = await this.client.keys(`${prefix}*`);
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
      return;
    }

    for (const key of this.memoryFallback.keys()) {
      if (key.startsWith(prefix)) {
        this.memoryFallback.delete(key);
      }
    }
  }
}
