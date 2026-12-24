import { Injectable, NotFoundException } from '@nestjs/common';
import { EndpointPolicy, Prisma } from '@prisma/client';
import { AuditAction } from '../../../shared/audit/audit-actions';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { GatewayConfigRepository } from '../infrastructure/gateway-config.repository';
import {
  CreateEndpointPolicyDto,
  CreateFirewallRuleDto,
} from '../presentation/http/dto/gateway.dto';
import { t } from '../../../shared/i18n/translate';

/** `null` organization = platform-wide rules, managed by platform admins only. */
type FirewallScope = { organizationId: string | null };

/** The only fields of a rule that leave the server. */
const RULE_FIELDS = {
  id: true,
  ruleType: true,
  cidrIp: true,
  description: true,
  isActive: true,
  blockedHits: true,
  createdAt: true,
} satisfies Prisma.IpFirewallRuleSelect;

/** The only fields of a policy that leave the server. */
const POLICY_FIELDS = {
  id: true,
  upstreamApiId: true,
  endpointPath: true,
  httpMethod: true,
  isPiiMaskingEnabled: true,
  isActive: true,
  createdAt: true,
} satisfies Prisma.EndpointPolicySelect;

@Injectable()
export class GatewayPoliciesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: GatewayConfigRepository,
    private readonly audit: AuditService,
  ) {}

  // ---- Firewall --------------------------------------------------------------

  listFirewallRules({ organizationId }: FirewallScope) {
    return this.prisma.ipFirewallRule.findMany({
      where: { organizationId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
      select: RULE_FIELDS,
    });
  }

  async createFirewallRule(user: AuthUser, scope: FirewallScope, dto: CreateFirewallRuleDto) {
    const rule = await this.prisma.ipFirewallRule.create({
      data: {
        organizationId: scope.organizationId,
        ruleType: dto.ruleType,
        cidrIp: dto.cidrIp,
        description: dto.description ?? '',
        createdBy: user.email,
      },
      select: RULE_FIELDS,
    });
    await this.audit.record(user, {
      action: 'FIREWALL_RULE_CREATED',
      resourceType: 'FIREWALL_RULE',
      resourceId: rule.id,
      description: `${rule.ruleType} ${rule.cidrIp}${scope.organizationId ? '' : ' (platform)'}`,
    });
    await this.cache.evictFirewall(scope.organizationId);
    return rule;
  }

  async toggleFirewallRule(user: AuthUser, scope: FirewallScope, id: string) {
    const rule = await this.findRule(scope, id);
    const updated = await this.prisma.ipFirewallRule.update({
      where: { id },
      data: { isActive: !rule.isActive },
      select: RULE_FIELDS,
    });
    await this.audit.record(user, {
      action: updated.isActive ? 'FIREWALL_RULE_RESUMED' : 'FIREWALL_RULE_PAUSED',
      resourceType: 'FIREWALL_RULE',
      resourceId: id,
      description: `${rule.ruleType} ${rule.cidrIp}`,
    });
    await this.cache.evictFirewall(scope.organizationId);
    return updated;
  }

  async deleteFirewallRule(user: AuthUser, scope: FirewallScope, id: string): Promise<void> {
    const rule = await this.findRule(scope, id);
    await this.prisma.ipFirewallRule.update({ where: { id }, data: { isDeleted: true } });
    await this.audit.record(user, {
      action: 'FIREWALL_RULE_DELETED',
      resourceType: 'FIREWALL_RULE',
      resourceId: id,
      description: `${rule.ruleType} ${rule.cidrIp}`,
    });
    await this.cache.evictFirewall(scope.organizationId);
  }

  private async findRule({ organizationId }: FirewallScope, id: string) {
    const rule = await this.prisma.ipFirewallRule.findFirst({
      where: { id, organizationId, isDeleted: false },
    });
    if (!rule) throw new NotFoundException(t('gateway.firewall_not_found'));
    return rule;
  }

  // ---- Endpoint policies ----------------------------------------------------------

  listPolicies(user: AuthUser, upstreamApiId?: string) {
    return this.prisma.endpointPolicy.findMany({
      where: { organizationId: user.orgId, ...(upstreamApiId ? { upstreamApiId } : {}) },
      select: { ...POLICY_FIELDS, upstreamApi: { select: { slug: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPolicy(user: AuthUser, dto: CreateEndpointPolicyDto) {
    // The API must belong to the caller's organization: no attaching policies to someone else's API.
    const api = await this.prisma.upstreamApi.findFirst({
      where: { id: dto.upstreamApiId, organizationId: user.orgId, isDeleted: false },
    });
    if (!api) throw new NotFoundException(t('gateway.api_not_found'));
    const policy = await this.prisma.endpointPolicy.create({
      data: { ...dto, organizationId: user.orgId },
      select: POLICY_FIELDS,
    });
    await this.auditPolicy(user, 'ENDPOINT_POLICY_CREATED', policy);
    await this.cache.evictPolicies(api.id);
    return policy;
  }

  async togglePolicy(user: AuthUser, id: string) {
    const policy = await this.findPolicy(user, id);
    const updated = await this.prisma.endpointPolicy.update({
      where: { id },
      data: { isActive: !policy.isActive },
      select: POLICY_FIELDS,
    });
    await this.auditPolicy(
      user,
      updated.isActive ? 'ENDPOINT_POLICY_RESUMED' : 'ENDPOINT_POLICY_PAUSED',
      policy,
    );
    await this.cache.evictPolicies(policy.upstreamApiId);
    return updated;
  }

  async deletePolicy(user: AuthUser, id: string): Promise<void> {
    const policy = await this.findPolicy(user, id);
    await this.prisma.endpointPolicy.delete({ where: { id } });
    await this.auditPolicy(user, 'ENDPOINT_POLICY_DELETED', policy);
    await this.cache.evictPolicies(policy.upstreamApiId);
  }

  private auditPolicy(
    user: AuthUser,
    action: AuditAction,
    policy: Pick<EndpointPolicy, 'id' | 'httpMethod' | 'endpointPath' | 'isPiiMaskingEnabled'>,
  ) {
    return this.audit.record(user, {
      action,
      resourceType: 'ENDPOINT_POLICY',
      resourceId: policy.id,
      description:
        `${policy.httpMethod} ${policy.endpointPath}, PII masking ` +
        (policy.isPiiMaskingEnabled ? 'on' : 'off'),
    });
  }

  private async findPolicy(user: AuthUser, id: string) {
    const policy = await this.prisma.endpointPolicy.findFirst({
      where: { id, organizationId: user.orgId },
    });
    if (!policy) throw new NotFoundException(t('gateway.policy_not_found'));
    return policy;
  }
}
