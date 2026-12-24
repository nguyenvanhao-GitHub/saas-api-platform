import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MemberRole, MemberStatus, Prisma, TeamMember } from '@prisma/client';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { toPageResponse } from '../../../shared/http/api-response';
import { customerMatches } from '../../../shared/prisma/customer-search';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { NotifierService } from '../../../shared/realtime/notifier.service';
import { RedisService } from '../../../shared/redis/redis.service';
import {
  CreateOrganizationDto,
  InviteMemberDto,
  ListOrganizationsQuery,
  RenameOrganizationDto,
  SetOrganizationStatusDto,
  UpdateMemberRoleDto,
} from '../presentation/http/dto/organization.dto';
import { TeamMemberResponse, TeamResponse } from '../presentation/http/dto/organization.responses';
import { EmailActions } from './email-actions.service';
import { makeOrgSlug } from './auth.service';
import { t } from '../../../shared/i18n/translate';

const MEMBER_USER = { select: { id: true, email: true, fullName: true } } as const;

/** What clients see of a member. The rest of the row stays here. */
function toMember(member: TeamMember & Pick<TeamMemberResponse, 'user'>): TeamMemberResponse {
  const { id, invitedEmail, role, status, createdAt, user } = member;
  return { id, invitedEmail, role, status, createdAt, user };
}

/** Enough for real use; stops a script from creating them without end. */
const MAX_OWNED = 20;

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
    private readonly notifier: NotifierService,
    private readonly redis: RedisService,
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
        organization: { select: { id: true, name: true, slug: true, suspendedAt: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return memberships.map(({ role, organization: { suspendedAt, ...organization } }) => ({
      ...organization,
      role,
      suspended: Boolean(suspendedAt),
      current: organization.id === user.orgId,
    }));
  }

  async create(user: AuthUser, dto: CreateOrganizationDto) {
    const owned = await this.prisma.organization.count({
      where: { ownerId: user.userId, isDeleted: false },
    });
    if (owned >= MAX_OWNED) throw new ConflictException(t('org.too_many', { max: MAX_OWNED }));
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
    const { id, name, slug } = organization;
    return { id, name, slug, role: MemberRole.OWNER, suspended: false };
  }

  /** The slug stays: it is part of every address the customer's programs call. */
  async rename(user: AuthUser, { name }: RenameOrganizationDto) {
    return this.prisma.$transaction(async (db) => {
      const before = await db.organization.findUniqueOrThrow({ where: { id: user.orgId } });
      const { id, slug, suspendedAt } = before;
      if (before.name !== name) {
        await db.organization.update({ where: { id }, data: { name, updatedBy: user.email } });
        await this.audit.record(
          user,
          {
            action: 'ORG_RENAMED',
            resourceType: 'ORGANIZATION',
            resourceId: id,
            description: `${before.name} -> ${name}`,
          },
          db,
        );
      }
      return { id, name, slug, role: user.orgRole, suspended: Boolean(suspendedAt) };
    });
  }

  /** The caller's token names a role they no longer have, so their next call refreshes it. */
  async transferOwnership(user: AuthUser, memberId: string): Promise<void> {
    if (user.orgRole !== MemberRole.OWNER) throw new ForbiddenException(t('org.only_owner'));
    const newOwner = await this.prisma.$transaction(
      async (db) => {
        const member = await db.teamMember.findFirst({
          where: { id: memberId, organizationId: user.orgId, isDeleted: false },
          include: { organization: { select: { name: true } } },
        });
        if (!member) throw new NotFoundException(t('org.member_not_found'));
        if (!member.userId || member.status !== MemberStatus.ACTIVE || member.role === 'OWNER')
          throw new ConflictException(t('org.member_not_active'));
        const mine = { organizationId: user.orgId, userId: user.userId, role: MemberRole.OWNER };
        const { count } = await db.teamMember.updateMany({
          where: mine,
          data: { role: MemberRole.ADMIN },
        });
        if (count !== 1) throw new ForbiddenException(t('org.only_owner'));
        await db.teamMember.update({ where: { id: memberId }, data: { role: MemberRole.OWNER } });
        await db.organization.update({
          where: { id: user.orgId },
          data: { ownerId: member.userId, updatedBy: user.email },
        });
        await this.notifier.store(
          [member.userId],
          'ownership_received',
          { email: user.email, organization: member.organization.name },
          'INFO',
          db,
        );
        await this.audit.record(
          user,
          {
            action: 'ORG_OWNER_CHANGED',
            resourceType: 'ORGANIZATION',
            resourceId: user.orgId,
            description: `${user.email} -> ${member.invitedEmail}`,
          },
          db,
        );
        return member.userId;
      },
      { isolationLevel: 'Serializable' },
    );
    this.notifier.announce([newOwner], { event: 'organization:owner' });
  }

  /** Their session goes on in another organization of theirs after the next refresh. */
  async leave(user: AuthUser): Promise<void> {
    if (user.orgRole === MemberRole.OWNER)
      throw new ForbiddenException(t('org.owner_cannot_leave'));
    await this.prisma.$transaction(async (db) => {
      const member = await db.teamMember.findFirstOrThrow({
        where: { organizationId: user.orgId, userId: user.userId, isDeleted: false },
      });
      await this.detach(db, member);
      await this.audit.record(
        user,
        {
          action: 'MEMBER_LEFT',
          resourceType: 'MEMBER',
          resourceId: member.id,
          description: member.invitedEmail,
        },
        db,
      );
    });
  }

  /** Every member may read this, so it does not say who suspended the organization or why. */
  async getCurrent(user: AuthUser): Promise<TeamResponse> {
    const { id, name, slug, members } = await this.prisma.organization.findUniqueOrThrow({
      where: { id: user.orgId },
      include: {
        members: {
          where: { isDeleted: false, status: { not: MemberStatus.REVOKED } },
          include: { user: MEMBER_USER },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    return { id, name, slug, members: members.map(toMember) };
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
        if (existing && !existing.isDeleted && existing.status === 'ACTIVE')
          throw new ConflictException(t('org.already_member'));
        const member = await db.teamMember.upsert({
          where: {
            organizationId_invitedEmail: { organizationId: user.orgId, invitedEmail: email },
          },
          update: {
            role: dto.role,
            status: MemberStatus.PENDING,
            isDeleted: false,
            userId: null,
            createdBy: user.email,
          },
          create: {
            organizationId: user.orgId,
            invitedEmail: email,
            role: dto.role,
            status: MemberStatus.PENDING,
            createdBy: user.email,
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
        return toMember({ ...member, user: null });
      },
      { isolationLevel: 'Serializable' },
    );
  }

  async updateRole(user: AuthUser, memberId: string, dto: UpdateMemberRoleDto) {
    if (dto.role === MemberRole.OWNER) throw new ForbiddenException(t('org.cannot_change_owner'));
    return toMember(await this.changeMember(user, memberId, dto.role));
  }

  async removeMember(user: AuthUser, memberId: string): Promise<void> {
    await this.changeMember(user, memberId);
  }

  private changeMember(user: AuthUser, memberId: string, role?: MemberRole) {
    return this.prisma.$transaction(async (db) => {
      const member = await db.teamMember.findFirst({
        where: { id: memberId, organizationId: user.orgId, isDeleted: false },
        include: { user: MEMBER_USER },
      });
      if (!member) throw new NotFoundException(t('org.member_not_found'));
      if (member.role === MemberRole.OWNER)
        throw new ForbiddenException(
          t(role ? 'org.cannot_change_owner' : 'org.cannot_remove_owner'),
        );
      if (role === member.role) return member;
      const updated = role
        ? await db.teamMember.update({ where: unchanged(member), data: { role } })
        : await this.detach(db, member);
      // Old JWTs must stay revoked even if an operator later restores the same role.
      if (member.status === 'ACTIVE' && member.userId) {
        await db.user.update({
          where: { id: member.userId },
          data: { sessionVersion: { increment: 1 } },
        });
      }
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
      return { ...updated, user: member.user };
    });
  }

  /** Ends a membership with everything that would still reach the person through it. */
  private async detach(db: Prisma.TransactionClient, member: TeamMember): Promise<TeamMember> {
    const { id, organizationId, userId } = member;
    await db.emailAction.deleteMany({ where: { memberId: id, purpose: 'INVITE' } });
    if (userId) {
      await db.usageAlert.updateMany({
        where: { organizationId, userId },
        data: { isDeleted: true },
      });
    }
    return db.teamMember.update({
      where: unchanged(member),
      data: { isDeleted: true, status: MemberStatus.REVOKED },
    });
  }

  // ---- platform administrators ----------------------------------------------

  async listAll(query: ListOrganizationsQuery) {
    const where: Prisma.OrganizationWhereInput = {
      isDeleted: false,
      ...(query.suspended ? { suspendedAt: { not: null } } : {}),
      ...(query.search ? customerMatches(query.search) : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.organization.findMany({
        where,
        select: {
          id: true,
          name: true,
          slug: true,
          createdAt: true,
          suspendedAt: true,
          suspendedReason: true,
          owner: { select: { email: true } },
          _count: {
            select: { members: { where: { isDeleted: false, status: MemberStatus.ACTIVE } } },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: query.skip,
        take: query.size,
      }),
      this.prisma.organization.count({ where }),
    ]);
    const content = rows.map(({ owner, _count, ...organization }) => ({
      ...organization,
      ownerEmail: owner.email,
      members: _count.members,
    }));
    return toPageResponse(content, total, query.page, query.size);
  }

  /**
   * Stops the API traffic of an organization, or lets it through again. Its people can
   * still sign in, pay and ask for help.
   */
  async setSuspended(admin: AuthUser, id: string, dto: SetOrganizationStatusDto): Promise<string> {
    const organization = await this.prisma.organization.findFirst({
      where: { id, isDeleted: false },
    });
    if (!organization) throw new NotFoundException(t('org.not_found'));
    const { name, slug, ownerId } = organization;
    const reason = dto.suspended ? dto.reason! : null;
    const changed = await this.prisma.$transaction(async (db) => {
      const { count } = await db.organization.updateMany({
        where: { id, suspendedAt: dto.suspended ? null : { not: null } },
        data: {
          suspendedAt: dto.suspended ? new Date() : null,
          suspendedReason: reason,
          updatedBy: admin.email,
        },
      });
      if (count === 0) return false;
      const key = dto.suspended ? 'org_suspended' : 'org_resumed';
      const params = { organization: name, ...(reason ? { reason } : {}) };
      await this.notifier.store([ownerId], key, params, dto.suspended ? 'WARNING' : 'INFO', db);
      await this.audit.record(
        { ...admin, orgId: id },
        {
          action: dto.suspended ? 'ORG_SUSPENDED' : 'ORG_RESUMED',
          resourceType: 'ORGANIZATION',
          resourceId: id,
          description: reason ? `${name}: ${reason}` : name,
        },
        db,
      );
      return true;
    });
    if (changed) {
      // The gateway keeps routes for up to 30 seconds.
      await this.redis.delByPrefix(`gw:route:${slug}:`);
      this.notifier.announce([ownerId], { event: 'organization:status' });
    }
    return name;
  }
}

/** Matches a member only as it was read, so two changes at once cannot both apply. */
const unchanged = ({ id, organizationId, role, status }: TeamMember) => ({
  id,
  organizationId,
  isDeleted: false,
  role,
  status,
});
