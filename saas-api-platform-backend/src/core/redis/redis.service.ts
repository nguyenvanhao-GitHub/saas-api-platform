import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

interface MemoryEntry {
  value: string;
  expiresAt?: number;
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private ready = false;
  private readonly memory = new Map<string, MemoryEntry>();

  constructor(private readonly config: ConfigService) {}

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
      this.ready = true;
      this.logger.log(`Connected to Redis at ${host}:${port}`);
    });

    this.client.on('error', () => {
      this.ready = false;
    });

    this.client.connect().catch(() => {
      this.ready = false;
      this.logger.warn('Redis unavailable; using in-memory fallback.');
    });
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
  }

  private getMemoryRaw(key: string): string | null {
    const entry = this.memory.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.memory.delete(key);
      return null;
    }
    return entry.value;
  }

  async get(key: string): Promise<string | null> {
    if (this.client && this.ready) {
      return this.client.get(key);
    }
    return this.getMemoryRaw(key);
  }

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.client && this.ready) {
      if (ttlSeconds && ttlSeconds > 0) {
        await this.client.set(key, value, 'EX', ttlSeconds);
      } else {
        await this.client.set(key, value);
      }
      return;
    }
    this.memory.set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined,
    });
  }

  async setJson(
    key: string,
    value: unknown,
    ttlSeconds?: number,
  ): Promise<void> {
    await this.set(key, JSON.stringify(value), ttlSeconds);
  }

  async incr(key: string, ttlSeconds?: number): Promise<number> {
    if (this.client && this.ready) {
      const next = await this.client.incr(key);
      if (next === 1 && ttlSeconds && ttlSeconds > 0) {
        await this.client.expire(key, ttlSeconds);
      }
      return next;
    }

    const current = Number(this.getMemoryRaw(key) ?? '0');
    const next = current + 1;
    const existing = this.memory.get(key);
    const expiresAt =
      existing?.expiresAt ??
      (ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined);
    this.memory.set(key, { value: String(next), expiresAt });
    return next;
  }

  async delByPrefix(prefix: string): Promise<void> {
    if (this.client && this.ready) {
      const keys = await this.client.keys(`${prefix}*`);
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
      return;
    }
    for (const key of this.memory.keys()) {
      if (key.startsWith(prefix)) {
        this.memory.delete(key);
      }
    }
  }

  async blacklistToken(token: string, ttlSeconds = 86400): Promise<void> {
    await this.set(`jwt:blacklist:${token}`, '1', ttlSeconds);
  }

  async isTokenBlacklisted(token: string): Promise<boolean> {
    const val = await this.get(`jwt:blacklist:${token}`);
    return val === '1';
  }
}
