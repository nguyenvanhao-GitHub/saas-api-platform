import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { MemberRole, MemberStatus } from '@prisma/client';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import {
  CreateOrganizationDto,
  InviteMemberDto,
  UpdateMemberRoleDto,
} from '../presentation/http/dto/organization.dto';
import { makeOrgSlug } from './auth.service';
import { t } from '../../../shared/i18n/translate';

const MEMBER_USER = { select: { id: true, email: true, fullName: true } } as const;

/**
 * Organizations and their members. Every method works on the caller's
 * *active* organization (`user.orgId` from the access token), so a member id
 * from another tenant simply does not exist here.
 */
@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listMine(user: AuthUser) {
    const memberships = await this.prisma.teamMember.findMany({
      where: {
        userId: user.userId,
        status: MemberStatus.ACTIVE,
        isDeleted: false,
        organization: { isDeleted: false },
      },
      select: {
        role: true,
        organization: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return memberships.map((m) => ({
      ...m.organization,
      role: m.role,
      current: m.organization.id === user.orgId,
    }));
  }

  async create(user: AuthUser, dto: CreateOrganizationDto) {
    const organization = await this.prisma.organization.create({
      data: {
        name: dto.name,
        slug: makeOrgSlug(dto.name),
        ownerId: user.userId,
        createdBy: user.email,
        members: {
          create: {
            userId: user.userId,
            invitedEmail: user.email,
            role: MemberRole.OWNER,
            status: MemberStatus.ACTIVE,
          },
        },
      },
    });
    await this.audit.record(
      { ...user, orgId: organization.id },
      { action: 'ORG_CREATED', resourceType: 'ORGANIZATION', resourceId: organization.id },
    );
    return organization;
  }

  async getCurrent(user: AuthUser) {
    return this.prisma.organization.findUniqueOrThrow({
      where: { id: user.orgId },
      include: {
        members: {
          where: { isDeleted: false, status: { not: MemberStatus.REVOKED } },
          include: { user: MEMBER_USER },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  async invite(user: AuthUser, dto: InviteMemberDto) {
    if (dto.role === MemberRole.OWNER) {
      throw new ForbiddenException(t('org.cannot_invite_owner'));
    }
    const linkedUser = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const status = linkedUser ? MemberStatus.ACTIVE : MemberStatus.PENDING;
    const member = await this.prisma.teamMember.upsert({
      where: {
        organizationId_invitedEmail: { organizationId: user.orgId, invitedEmail: dto.email },
      },
      update: { role: dto.role, status, isDeleted: false, userId: linkedUser?.id ?? null },
      create: {
        organizationId: user.orgId,
        userId: linkedUser?.id ?? null,
        invitedEmail: dto.email,
        role: dto.role,
        status,
      },
    });
    await this.audit.record(user, {
      action: 'MEMBER_INVITED',
      resourceType: 'MEMBER',
      resourceId: member.id,
      description: `${dto.email} as ${dto.role}`,
    });
    return member;
  }

  async updateRole(user: AuthUser, memberId: string, dto: UpdateMemberRoleDto) {
    const member = await this.findMember(user, memberId);
    if (member.role === MemberRole.OWNER || dto.role === MemberRole.OWNER) {
      throw new ForbiddenException(t('org.cannot_change_owner'));
    }
    const updated = await this.prisma.teamMember.update({
      where: { id: member.id },
      data: { role: dto.role },
    });
    await this.audit.record(user, {
      action: 'MEMBER_ROLE_CHANGED',
      resourceType: 'MEMBER',
      resourceId: member.id,
      description: `${member.invitedEmail}: ${member.role} -> ${dto.role}`,
    });
    return updated;
  }

  async removeMember(user: AuthUser, memberId: string): Promise<void> {
    const member = await this.findMember(user, memberId);
    if (member.role === MemberRole.OWNER) {
      throw new ForbiddenException(t('org.cannot_remove_owner'));
    }
    await this.prisma.teamMember.update({
      where: { id: member.id },
      data: { isDeleted: true, status: MemberStatus.REVOKED },
    });
    await this.audit.record(user, {
      action: 'MEMBER_REMOVED',
      resourceType: 'MEMBER',
      resourceId: member.id,
      description: member.invitedEmail,
    });
  }

  /** Tenant-scoped lookup: ids from other organizations answer 404, not 403. */
  private async findMember(user: AuthUser, memberId: string) {
    const member = await this.prisma.teamMember.findFirst({
      where: { id: memberId, organizationId: user.orgId, isDeleted: false },
    });
    if (!member) throw new NotFoundException(t('org.member_not_found'));
    return member;
  }
}
