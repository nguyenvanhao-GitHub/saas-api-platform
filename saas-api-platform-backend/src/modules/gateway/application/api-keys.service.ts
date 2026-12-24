import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ApiKey } from '@prisma/client';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { ApiKeyRules } from '../domain/api-key.rules';
import { GatewayConfigRepository } from '../infrastructure/gateway-config.repository';
import { CreateApiKeyDto, UpdateApiKeyDto } from '../presentation/http/dto/gateway.dto';
import { t } from '../../../shared/i18n/translate';

export type ApiKeyView = Omit<ApiKey, 'keyHash' | 'updatedAt' | 'updatedBy' | 'isDeleted'> & {
  maskedKey: string;
};

/** The only fields of a key that leave the server; its hash never does. */
function toView(key: ApiKey): ApiKeyView {
  const { id, organizationId, userId, keyName, keyPrefix, allowedApis, ipWhitelist } = key;
  const { rateLimitPerMinute, isActive, expiresAt, lastUsedAt, createdAt, createdBy } = key;
  const maskedKey = `${keyPrefix}••••••••`;
  return {
    ...{ id, organizationId, userId, keyName, keyPrefix, maskedKey, allowedApis, ipWhitelist },
    ...{ rateLimitPerMinute, isActive, expiresAt, lastUsedAt, createdAt, createdBy },
  };
}

@Injectable()
export class ApiKeysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: GatewayConfigRepository,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthUser): Promise<ApiKeyView[]> {
    const keys = await this.prisma.apiKey.findMany({
      where: { organizationId: user.orgId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
    return keys.map(toView);
  }

  /**
   * The plaintext key exists only in this response. After that the platform
   * itself cannot show it again: only its hash is stored.
   */
  async create(user: AuthUser, dto: CreateApiKeyDto): Promise<ApiKeyView & { apiKey: string }> {
    this.assertFutureExpiry(dto);
    const secret = ApiKeyRules.generate();
    const created = await this.prisma.$transaction(async (tx) => {
      const key = await tx.apiKey.create({
        data: {
          organizationId: user.orgId,
          userId: user.userId,
          keyName: dto.keyName,
          keyPrefix: ApiKeyRules.prefix(secret),
          keyHash: ApiKeyRules.hash(secret),
          allowedApis: dto.allowedApis,
          ipWhitelist: dto.ipWhitelist?.trim() || null,
          rateLimitPerMinute: dto.rateLimitPerMinute,
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
          createdBy: user.email,
        },
      });
      await this.audit.record(
        user,
        {
          action: 'API_KEY_CREATED',
          resourceType: 'API_KEY',
          resourceId: key.id,
          description: key.keyName,
        },
        tx,
      );
      return key;
    });
    return { ...toView(created), apiKey: secret };
  }

  /** Changes who may use a key and how much. The secret stays the same, so callers keep working. */
  async update(user: AuthUser, id: string, dto: UpdateApiKeyDto): Promise<ApiKeyView> {
    const key = await this.find(user, id);
    this.assertFutureExpiry(dto);
    const updated = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.apiKey.update({
        where: { id },
        data: {
          keyName: dto.keyName,
          allowedApis: dto.allowedApis,
          ipWhitelist: dto.ipWhitelist === undefined ? undefined : dto.ipWhitelist || null,
          rateLimitPerMinute: dto.rateLimitPerMinute,
          expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : dto.expiresAt,
          updatedBy: user.email,
        },
      });
      await this.audit.record(
        user,
        {
          action: 'API_KEY_UPDATED',
          resourceType: 'API_KEY',
          resourceId: id,
          description: updated.keyName,
        },
        tx,
      );
      return updated;
    });
    await this.cache.evictApiKey(key.keyHash);
    return toView(updated);
  }

  async toggle(user: AuthUser, id: string): Promise<ApiKeyView> {
    const key = await this.find(user, id);
    const updated = await this.prisma.apiKey.update({
      where: { id },
      data: { isActive: !key.isActive, updatedBy: user.email },
    });
    await this.audit.record(user, {
      action: updated.isActive ? 'API_KEY_RESUMED' : 'API_KEY_PAUSED',
      resourceType: 'API_KEY',
      resourceId: id,
    });
    await this.cache.evictApiKey(key.keyHash);
    return toView(updated);
  }

  async revoke(user: AuthUser, id: string): Promise<void> {
    const key = await this.find(user, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.apiKey.update({
        where: { id },
        data: { isDeleted: true, isActive: false, updatedBy: user.email },
      });
      await this.audit.record(
        user,
        {
          action: 'API_KEY_REVOKED',
          resourceType: 'API_KEY',
          resourceId: id,
          description: key.keyName,
        },
        tx,
      );
    });
    // Without this the revoked key would keep working until the 30 s cache expires.
    await this.cache.evictApiKey(key.keyHash);
  }

  private assertFutureExpiry({ expiresAt }: UpdateApiKeyDto): void {
    if (expiresAt && ApiKeyRules.isExpired(expiresAt)) {
      throw new BadRequestException(t('gateway.key_expiry_past'));
    }
  }

  private async find(user: AuthUser, id: string): Promise<ApiKey> {
    const key = await this.prisma.apiKey.findFirst({
      where: { id, organizationId: user.orgId, isDeleted: false },
    });
    if (!key) throw new NotFoundException(t('gateway.key_not_found'));
    return key;
  }
}
