import { Injectable, NotFoundException } from '@nestjs/common';
import { ApiKey } from '@prisma/client';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { generateSecretKey, maskApiKey } from '../../../shared/utils/crypto.util';
import {
  CreateApiKeyDto,
  CreateEndpointPolicyDto,
  CreateFirewallRuleDto,
} from '../presentation/http/dto/gateway.dto';

type ApiKeyView = Omit<ApiKey, 'apiKey'> & { maskedKey: string };

function toView(key: ApiKey): ApiKeyView {
  const { apiKey, ...rest } = key;
  return { ...rest, maskedKey: maskApiKey(apiKey) };
}

/** CRUD for the gateway's configuration: API keys, firewall rules, policies. */
@Injectable()
export class GatewayAdminService {
  constructor(private readonly prisma: PrismaService) {}

  // ---- API keys -----------------------------------------------------------

  async listKeys(user: AuthUser): Promise<ApiKeyView[]> {
    const keys = await this.prisma.apiKey.findMany({
      where: { userId: user.userId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
    return keys.map(toView);
  }

  /** The full key is returned only here, once, at creation time. */
  async createKey(user: AuthUser, dto: CreateApiKeyDto) {
    const secret = generateSecretKey('sk_live_');
    const created = await this.prisma.apiKey.create({
      data: {
        userId: user.userId,
        keyName: dto.keyName,
        apiKey: secret,
        scopes: dto.scopes ?? 'read:all,write:all',
        ipWhitelist: dto.ipWhitelist ?? null,
        rateLimitPerMinute: dto.rateLimitPerMinute ?? 60,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        createdBy: user.email,
      },
    });
    return { ...toView(created), apiKey: secret };
  }

  async toggleKey(user: AuthUser, id: string): Promise<ApiKeyView> {
    const key = await this.findOwnedKey(user, id);
    return toView(
      await this.prisma.apiKey.update({ where: { id }, data: { isActive: !key.isActive } }),
    );
  }

  async revokeKey(user: AuthUser, id: string): Promise<void> {
    await this.findOwnedKey(user, id);
    await this.prisma.apiKey.update({ where: { id }, data: { isDeleted: true, isActive: false } });
  }

  private async findOwnedKey(user: AuthUser, id: string): Promise<ApiKey> {
    const key = await this.prisma.apiKey.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!key) throw new NotFoundException('API key không tồn tại');
    return key;
  }

  // ---- Firewall -----------------------------------------------------------

  listFirewallRules() {
    return this.prisma.ipFirewallRule.findMany({
      where: { isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
  }

  createFirewallRule(user: AuthUser, dto: CreateFirewallRuleDto) {
    return this.prisma.ipFirewallRule.create({
      data: {
        ruleType: dto.ruleType,
        cidrIp: dto.cidrIp,
        description: dto.description ?? '',
        createdBy: user.email,
      },
    });
  }

  async toggleFirewallRule(id: string) {
    const rule = await this.prisma.ipFirewallRule.findFirst({ where: { id, isDeleted: false } });
    if (!rule) throw new NotFoundException('Không tìm thấy quy tắc tường lửa');
    return this.prisma.ipFirewallRule.update({ where: { id }, data: { isActive: !rule.isActive } });
  }

  async deleteFirewallRule(id: string): Promise<void> {
    await this.prisma.ipFirewallRule.update({ where: { id }, data: { isDeleted: true } });
  }

  // ---- Endpoint policies --------------------------------------------------

  listPolicies() {
    return this.prisma.endpointPolicy.findMany({ orderBy: { createdAt: 'desc' } });
  }

  createPolicy(dto: CreateEndpointPolicyDto) {
    return this.prisma.endpointPolicy.create({
      data: {
        endpointPath: dto.endpointPath,
        httpMethod: dto.httpMethod,
        rateLimitPerMin: dto.rateLimitPerMin,
        burstCapacity: dto.burstCapacity,
        jsonSchemaValidation: dto.jsonSchemaValidation ?? null,
        isPiiMaskingEnabled: dto.isPiiMaskingEnabled,
      },
    });
  }

  async togglePolicy(id: string) {
    const policy = await this.prisma.endpointPolicy.findUnique({ where: { id } });
    if (!policy) throw new NotFoundException('Không tìm thấy endpoint policy');
    return this.prisma.endpointPolicy.update({
      where: { id },
      data: { isActive: !policy.isActive },
    });
  }

  async deletePolicy(id: string): Promise<void> {
    await this.prisma.endpointPolicy.delete({ where: { id } });
  }
}
