import { Injectable } from '@nestjs/common';
import { FirewallRuleType } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';

/** Plain-JSON snapshots cached in Redis: everything the hot path needs, nothing more. */
export interface CachedRoute {
  organizationId: string;
  organizationSlug: string;
  /** Set while an administrator keeps the organization's traffic stopped. */
  suspended?: boolean;
  planRpm?: number;
  api: {
    id: string;
    slug: string;
    baseUrl: string;
    timeoutMs: number;
    cacheTtlSeconds: number;
    rateLimitPerMinute: number;
  };
}

export interface CachedApiKey {
  id: string;
  organizationId: string;
  allowedApis: string[];
  ipWhitelist: string | null;
  rateLimitPerMinute: number;
  isActive: boolean;
  expiresAt: string | null;
}

export interface CachedFirewallRule {
  id: string;
  ruleType: FirewallRuleType;
  cidrIp: string;
  isActive: boolean;
}

export interface CachedPolicy {
  id: string;
  endpointPath: string;
  httpMethod: string;
  isPiiMaskingEnabled: boolean;
  isActive: boolean;
}

const TTL_SECONDS = 30;
/** Cached "does not exist" marker so a flood of bad keys cannot hammer PostgreSQL. */
const MISSING = { missing: true } as const;
type Cached<T> = T | typeof MISSING;

/**
 * Read model for the gateway data plane. Every proxied request needs a route,
 * an API key, firewall rules and policies; reading them from PostgreSQL each
 * time would make the database the bottleneck. They are cached for 30 s and
 * evicted explicitly whenever the control plane changes them.
 */
@Injectable()
export class GatewayConfigRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  route(orgSlug: string, apiSlug: string): Promise<CachedRoute | null> {
    return this.cached(`gw:route:${orgSlug}:${apiSlug}`, async () => {
      const api = await this.prisma.upstreamApi.findFirst({
        where: {
          slug: apiSlug,
          isActive: true,
          isDeleted: false,
          organization: { slug: orgSlug, isDeleted: false },
        },
        include: {
          organization: {
            select: {
              id: true,
              slug: true,
              suspendedAt: true,
              subscriptions: {
                where: { status: 'ACTIVE', isDeleted: false },
                select: { rateLimitPerMinute: true },
              },
            },
          },
        },
      });
      if (!api) return null;
      return {
        organizationId: api.organization.id,
        organizationSlug: api.organization.slug,
        suspended: Boolean(api.organization.suspendedAt),
        planRpm: api.organization.subscriptions.length
          ? Math.max(...api.organization.subscriptions.map((s) => s.rateLimitPerMinute))
          : undefined,
        api: {
          id: api.id,
          slug: api.slug,
          baseUrl: api.baseUrl,
          timeoutMs: api.timeoutMs,
          cacheTtlSeconds: api.cacheTtlSeconds,
          rateLimitPerMinute: api.rateLimitPerMinute,
        },
      };
    });
  }

  apiKey(keyHash: string): Promise<CachedApiKey | null> {
    return this.cached(`gw:key:${keyHash}`, async () => {
      const key = await this.prisma.apiKey.findFirst({ where: { keyHash, isDeleted: false } });
      if (!key) return null;
      return {
        id: key.id,
        organizationId: key.organizationId,
        allowedApis: key.allowedApis,
        ipWhitelist: key.ipWhitelist,
        rateLimitPerMinute: key.rateLimitPerMinute,
        isActive: key.isActive,
        expiresAt: key.expiresAt?.toISOString() ?? null,
      };
    });
  }

  /** Platform-wide rules plus the organization's own. */
  async firewallRules(organizationId: string): Promise<CachedFirewallRule[]> {
    return (
      (await this.cached(`gw:fw:${organizationId}`, () =>
        this.prisma.ipFirewallRule.findMany({
          where: {
            isActive: true,
            isDeleted: false,
            OR: [{ organizationId }, { organizationId: null }],
          },
          select: { id: true, ruleType: true, cidrIp: true, isActive: true },
        }),
      )) ?? []
    );
  }

  async policies(upstreamApiId: string): Promise<CachedPolicy[]> {
    return (
      (await this.cached(`gw:policy:${upstreamApiId}`, () =>
        this.prisma.endpointPolicy.findMany({
          where: { upstreamApiId, isActive: true },
          select: {
            id: true,
            endpointPath: true,
            httpMethod: true,
            isPiiMaskingEnabled: true,
            isActive: true,
          },
        }),
      )) ?? []
    );
  }

  // ---- invalidation (called by the control plane) ---------------------------

  evictRoute(orgSlug: string, apiSlug: string) {
    return this.redis.del(`gw:route:${orgSlug}:${apiSlug}`);
  }

  evictApiKey(keyHash: string) {
    return this.redis.del(`gw:key:${keyHash}`);
  }

  /** Platform rules affect every organization, so `null` clears them all. */
  evictFirewall(organizationId: string | null) {
    return organizationId
      ? this.redis.del(`gw:fw:${organizationId}`)
      : this.redis.delByPrefix('gw:fw:');
  }

  evictPolicies(upstreamApiId: string) {
    return this.redis.del(`gw:policy:${upstreamApiId}`);
  }

  private async cached<T>(key: string, load: () => Promise<T | null>): Promise<T | null> {
    const hit = await this.redis.getJson<Cached<T>>(key);
    if (hit) return isMissing(hit) ? null : hit;
    const value = await load();
    await this.redis.setJson(key, value ?? MISSING, TTL_SECONDS);
    return value;
  }
}

function isMissing<T>(value: Cached<T>): value is typeof MISSING {
  return typeof value === 'object' && value !== null && 'missing' in value;
}
