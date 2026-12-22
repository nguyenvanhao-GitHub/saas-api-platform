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
import { EmailActions } from './email-actions.service';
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
    private readonly actions: EmailActions,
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
    return this.prisma.$transaction(
      async (db) => {
        const email = dto.email.toLowerCase().trim();
        const existing = await db.teamMember.findUnique({
          where: {
            organizationId_invitedEmail: { organizationId: user.orgId, invitedEmail: email },
          },
        });
        if (
          existing &&
          (existing.role === 'OWNER' || (!existing.isDeleted && existing.status === 'ACTIVE'))
        )
          throw new ForbiddenException(t('org.cannot_change_owner'));
        const member = await db.teamMember.upsert({
          where: {
            organizationId_invitedEmail: { organizationId: user.orgId, invitedEmail: email },
          },
          update: { role: dto.role, status: MemberStatus.PENDING, isDeleted: false, userId: null },
          create: {
            organizationId: user.orgId,
            invitedEmail: email,
            role: dto.role,
            status: MemberStatus.PENDING,
          },
        });
        await this.actions.send(db, 'INVITE', email, member.id);
        await this.audit.record(
          user,
          {
            action: 'MEMBER_INVITED',
            resourceType: 'MEMBER',
            resourceId: member.id,
            description: email,
          },
          db,
        );
        return member;
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async updateRole(user: AuthUser, memberId: string, dto: UpdateMemberRoleDto) {
    if (dto.role === MemberRole.OWNER) throw new ForbiddenException(t('org.cannot_change_owner'));
    return this.changeMember(user, memberId, dto.role);
  }

  async removeMember(user: AuthUser, memberId: string): Promise<void> {
    await this.changeMember(user, memberId);
  }

  private changeMember(user: AuthUser, memberId: string, role?: MemberRole) {
    return this.prisma.$transaction(async (db) => {
      const member = await db.teamMember.findFirst({
        where: { id: memberId, organizationId: user.orgId, isDeleted: false },
      });
      if (!member) throw new NotFoundException(t('org.member_not_found'));
      if (member.role === MemberRole.OWNER)
        throw new ForbiddenException(
          t(role ? 'org.cannot_change_owner' : 'org.cannot_remove_owner'),
        );
      if (role === member.role) return member;
      const updated = await db.teamMember.update({
        where: {
          id: member.id,
          organizationId: user.orgId,
          isDeleted: false,
          role: member.role,
          status: member.status,
        },
        data: role ? { role } : { isDeleted: true, status: MemberStatus.REVOKED },
      });
      // Old JWTs must stay revoked even if an operator later restores the same role.
      if (member.status === 'ACTIVE' && member.userId) {
        await db.user.update({
          where: { id: member.userId },
          data: { sessionVersion: { increment: 1 } },
        });
      }
      if (!role) await db.emailAction.deleteMany({ where: { memberId, purpose: 'INVITE' } });
      await this.audit.record(
        user,
        {
          action: role ? 'MEMBER_ROLE_CHANGED' : 'MEMBER_REMOVED',
          resourceType: 'MEMBER',
          resourceId: member.id,
          description: role
            ? member.invitedEmail + ': ' + member.role + ' -> ' + role
            : member.invitedEmail,
        },
        db,
      );
      return updated;
    });
  }
}
