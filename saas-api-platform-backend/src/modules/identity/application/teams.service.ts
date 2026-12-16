import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { MemberRole, MemberStatus } from '@prisma/client';
import { AuthUser } from '../../../shared/auth/auth-user';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { InviteMemberDto, UpdateMemberRoleDto } from '../presentation/http/dto/team.dto';

const MANAGER_ROLES: MemberRole[] = [MemberRole.OWNER, MemberRole.ADMIN];

@Injectable()
export class TeamsService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyOrganization(user: AuthUser) {
    const existing = await this.prisma.organization.findFirst({
      where: { ownerId: user.userId, isDeleted: false },
      include: { members: { where: { isDeleted: false } } },
    });
    if (existing) return existing;

    return this.prisma.organization.create({
      data: {
        name: `${user.email.split('@')[0]}'s Workspace`,
        slug: `org-${user.userId.slice(0, 8)}`,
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
      include: { members: { where: { isDeleted: false } } },
    });
  }

  async invite(user: AuthUser, dto: InviteMemberDto) {
    const org = await this.getMyOrganization(user);
    await this.assertCanManage(org.id, user.userId);
    if (dto.role === MemberRole.OWNER) {
      throw new ForbiddenException('Không thể mời thêm chủ sở hữu');
    }
    const linkedUser = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const status = linkedUser ? MemberStatus.ACTIVE : MemberStatus.PENDING;
    return this.prisma.teamMember.upsert({
      where: { organizationId_invitedEmail: { organizationId: org.id, invitedEmail: dto.email } },
      update: { role: dto.role, status, isDeleted: false },
      create: {
        organizationId: org.id,
        userId: linkedUser?.id ?? null,
        invitedEmail: dto.email,
        role: dto.role,
        status,
      },
    });
  }

  async updateRole(user: AuthUser, memberId: string, dto: UpdateMemberRoleDto) {
    const member = await this.findMemberManagedBy(user, memberId);
    if (member.role === MemberRole.OWNER || dto.role === MemberRole.OWNER) {
      throw new ForbiddenException('Không thể thay đổi quyền chủ sở hữu');
    }
    return this.prisma.teamMember.update({ where: { id: member.id }, data: { role: dto.role } });
  }

  async removeMember(user: AuthUser, memberId: string): Promise<void> {
    const member = await this.findMemberManagedBy(user, memberId);
    if (member.role === MemberRole.OWNER) {
      throw new ForbiddenException('Không thể xóa chủ sở hữu khỏi nhóm');
    }
    await this.prisma.teamMember.update({
      where: { id: member.id },
      data: { isDeleted: true, status: MemberStatus.REVOKED },
    });
  }

  /**
   * Loads a member and checks that the caller manages that member's
   * organization. Previously any logged-in user could change the role of any
   * member id they guessed (IDOR).
   */
  private async findMemberManagedBy(user: AuthUser, memberId: string) {
    const member = await this.prisma.teamMember.findFirst({
      where: { id: memberId, isDeleted: false },
    });
    if (!member) throw new NotFoundException('Không tìm thấy thành viên');
    await this.assertCanManage(member.organizationId, user.userId);
    return member;
  }

  private async assertCanManage(organizationId: string, userId: string): Promise<void> {
    const membership = await this.prisma.teamMember.findFirst({
      where: { organizationId, userId, status: MemberStatus.ACTIVE, isDeleted: false },
    });
    if (!membership || !MANAGER_ROLES.includes(membership.role)) {
      // Same response as "not found" so member ids of other teams cannot be probed.
      throw new NotFoundException('Không tìm thấy thành viên');
    }
  }
}
