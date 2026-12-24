import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import {
  assertSafeUrl,
  DestinationPolicy,
  parseHostList,
  UnsafeDestinationError,
} from '../../../shared/net/safe-http';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { GatewayConfigRepository } from '../infrastructure/gateway-config.repository';
import { CreateUpstreamApiDto, UpdateUpstreamApiDto } from '../presentation/http/dto/gateway.dto';
import { t } from '../../../shared/i18n/translate';

/** The only fields of an API that leave the server. */
const API_FIELDS = {
  id: true,
  slug: true,
  name: true,
  description: true,
  baseUrl: true,
  timeoutMs: true,
  cacheTtlSeconds: true,
  rateLimitPerMinute: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.UpstreamApiSelect;

@Injectable()
export class UpstreamApisService {
  private readonly destinationPolicy: DestinationPolicy;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: GatewayConfigRepository,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.destinationPolicy = {
      allowPrivateHosts: parseHostList(config.get<string>('OUTBOUND_ALLOW_PRIVATE_HOSTS')),
      allowHttp: config.get<string>('NODE_ENV') !== 'production',
    };
  }

  async list(user: AuthUser) {
    const [apis, organization] = await Promise.all([
      this.prisma.upstreamApi.findMany({
        where: { organizationId: user.orgId, isDeleted: false },
        orderBy: { createdAt: 'asc' },
        select: API_FIELDS,
      }),
      this.prisma.organization.findUniqueOrThrow({
        where: { id: user.orgId },
        select: { slug: true },
      }),
    ]);
    return apis.map((api) => ({ ...api, gatewayPath: `/gw/${organization.slug}/${api.slug}` }));
  }

  async get(user: AuthUser, id: string) {
    const api = await this.prisma.upstreamApi.findFirst({
      where: { id, organizationId: user.orgId, isDeleted: false },
      select: API_FIELDS,
    });
    if (!api) throw new NotFoundException(t('gateway.api_not_found'));
    return api;
  }

  async create(user: AuthUser, dto: CreateUpstreamApiDto) {
    await this.assertReachableSafely(dto.baseUrl);
    const created = await this.prisma.upstreamApi.create({
      data: { ...dto, organizationId: user.orgId, createdBy: user.email },
      select: API_FIELDS,
    });
    await this.audit.record(user, {
      action: 'UPSTREAM_CREATED',
      resourceType: 'UPSTREAM_API',
      resourceId: created.id,
      description: `${created.slug} -> ${created.baseUrl}`,
    });
    await this.evict(user, created.slug);
    return created;
  }

  async update(user: AuthUser, id: string, dto: UpdateUpstreamApiDto) {
    const existing = await this.get(user, id);
    if (dto.baseUrl) await this.assertReachableSafely(dto.baseUrl);
    const { updated, keys } = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.upstreamApi.update({
        where: { id: existing.id },
        data: dto,
        select: API_FIELDS,
      });
      const renamed = updated.slug !== existing.slug;
      // Keys name the APIs they may call by slug, so a rename has to follow in them.
      const keys = renamed
        ? await tx.$queryRaw<Array<{ key_hash: string }>>`
            UPDATE api_keys
            SET allowed_apis = array_replace(allowed_apis, ${existing.slug}, ${updated.slug}),
                updated_at = now()
            WHERE organization_id = ${user.orgId}::uuid AND ${existing.slug} = ANY(allowed_apis)
            RETURNING key_hash`
        : [];
      await this.audit.record(
        user,
        {
          action: 'UPSTREAM_UPDATED',
          resourceType: 'UPSTREAM_API',
          resourceId: id,
          description: renamed ? `${existing.slug} -> ${updated.slug}` : updated.slug,
        },
        tx,
      );
      return { updated, keys };
    });
    for (const key of keys) await this.cache.evictApiKey(key.key_hash);
    await this.evict(user, existing.slug);
    if (updated.slug !== existing.slug) await this.evict(user, updated.slug);
    return updated;
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    const existing = await this.get(user, id);
    // Free the slug so it can be reused, keep the row for traces and audit.
    await this.prisma.upstreamApi.update({
      where: { id },
      data: {
        isDeleted: true,
        isActive: false,
        // At most 64 characters, the size of the column.
        slug: `${existing.slug.slice(0, 41)}--deleted-${Date.now()}`,
      },
    });
    await this.audit.record(user, {
      action: 'UPSTREAM_DELETED',
      resourceType: 'UPSTREAM_API',
      resourceId: id,
      description: existing.slug,
    });
    await this.evict(user, existing.slug);
  }

  private async assertReachableSafely(baseUrl: string): Promise<void> {
    try {
      await assertSafeUrl(baseUrl, this.destinationPolicy);
    } catch (error) {
      if (error instanceof UnsafeDestinationError) throw new BadRequestException(error.message);
      throw error;
    }
  }

  private async evict(user: AuthUser, slug: string): Promise<void> {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: user.orgId },
      select: { slug: true },
    });
    await this.cache.evictRoute(org.slug, slug);
  }
}
