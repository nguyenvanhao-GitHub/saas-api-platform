import { ServiceUnavailableException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import Redis from 'ioredis';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

interface MemoryEntry {
  value: string;
  expiresAt?: number;
}

@Injectable()
export class RedisService implements OnModuleInit {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private ready = false;
  private readonly memory = new Map<string, MemoryEntry>();

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const host = this.config.get<string>('REDIS_HOST');
    if (!host) {
      this.logger.warn('REDIS_HOST not set; using in-memory fallback.');
      return;
    }
    const port = Number(this.config.get<string>('REDIS_PORT', '6379'));

    this.client = new Redis({
      host,
      port,
      password: this.config.get<string>('REDIS_PASSWORD') || undefined,
      maxRetriesPerRequest: 1,
      retryStrategy: (times) => Math.min(times * 200, 5000),
      lazyConnect: true,
    });

    this.client.on('ready', () => {
      this.memory.clear();
      this.ready = true;
      this.logger.log(`Connected to Redis at ${host}:${port}`);
    });

    this.client.on('close', () => {
      this.ready = false;
      this.logger.warn('Redis connection closed, readiness check unavailable');
    });
    this.client.on('error', () => {
      this.ready = false;
    });

    // Await the first connection so the app never serves requests from the
    // in-memory fallback while Redis is merely still connecting.
    await this.client
      .connect()
      .then(() => {
        this.ready = true;
      })
      .catch(() => {
        this.ready = false;
        this.logger.warn('Redis unavailable; using in-memory fallback.');
      });
  }

  /** Called by SharedModule at the end of a shutdown. */
  async close(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
  }

  private assertFallback(key: string) {
    if (
      this.config.get('NODE_ENV') === 'production' &&
      /^(rt:|rtfam:|rtused:|jwt:|lock:)/.test(key)
    ) {
      throw new ServiceUnavailableException();
    }
  }

  private reserve(key: string) {
    if (this.memory.size >= 10000 && !this.memory.has(key))
      this.memory.delete(this.memory.keys().next().value!);
  }
  private getMemoryRaw(key: string): string | null {
    this.assertFallback(key);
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
    this.assertFallback(key);
    this.reserve(key);
    this.memory.set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined,
    });
  }

  /** SET NX: stores the value only if the key does not exist. True when this call stored it. */
  async setIfAbsent(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    if (this.client && this.ready) {
      return (await this.client.set(key, value, 'EX', ttlSeconds, 'NX')) === 'OK';
    }
    if (this.getMemoryRaw(key) !== null) return false;
    this.reserve(key);
    this.memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
    return true;
  }

  async setJson(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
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
    this.reserve(key);
    const existing = this.memory.get(key);
    const expiresAt =
      existing?.expiresAt ?? (ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined);
    this.memory.set(key, { value: String(next), expiresAt });
    return next;
  }

  async delByPrefix(prefix: string): Promise<void> {
    if (this.client && this.ready) {
      // SCAN instead of KEYS: KEYS blocks Redis while it walks the whole keyspace.
      let cursor = '0';
      do {
        const [next, keys] = await this.client.scan(cursor, 'MATCH', `${prefix}*`, 'COUNT', 200);
        cursor = next;
        if (keys.length > 0) await this.client.del(...keys);
      } while (cursor !== '0');
      return;
    }
    for (const key of this.memory.keys()) {
      if (key.startsWith(prefix)) {
        this.memory.delete(key);
      }
    }
  }

  /** Raw client for advanced commands (Lua scripts). Null when Redis is unavailable. */
  getClient(): Redis | null {
    return this.client && this.ready ? this.client : null;
  }

  async ping(): Promise<boolean> {
    const client = this.getClient();
    if (!client) return false;
    return (await client.ping().catch(() => '')) === 'PONG';
  }

  async del(...keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    if (this.client && this.ready) {
      await this.client.del(...keys);
      return;
    }
    for (const key of keys) {
      this.assertFallback(key);
      this.memory.delete(key);
    }
  }

  /** Keys are a hash of the token, so no usable credential ever sits in Redis. */
  async blacklistToken(token: string, ttlSeconds = 900): Promise<void> {
    await this.set(`jwt:blacklist:${sha256(token)}`, '1', ttlSeconds);
  }

  async isTokenBlacklisted(token: string): Promise<boolean> {
    return (await this.get(`jwt:blacklist:${sha256(token)}`)) === '1';
  }
}
