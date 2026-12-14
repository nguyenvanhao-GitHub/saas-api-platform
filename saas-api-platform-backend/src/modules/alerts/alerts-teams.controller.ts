import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthUserPayload,
  CurrentUser,
  JwtAuthGuard,
} from '../../core/auth/auth-guards';
import { ok } from '../../core/http/api-response';
import { PrismaService } from '../../core/prisma/prisma.service';

@ApiTags('Usage Alerts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('alerts')
export class AlertsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'List current user usage alerts' })
  async list(@CurrentUser() user: AuthUserPayload) {
    const items = await this.prisma.usageAlert.findMany({
      where: { userId: user.userId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
    return ok(items);
  }

  @Post()
  @ApiOperation({ summary: 'Create a quota alert rule' })
  async create(
    @CurrentUser() user: AuthUserPayload,
    @Body()
    body: { thresholdPercentage: number; channel: string; destination?: string },
  ) {
    const created = await this.prisma.usageAlert.create({
      data: {
        userId: user.userId,
        thresholdPercentage: Number(body.thresholdPercentage ?? 80),
        channel: body.channel || 'IN_APP',
        destination: body.destination || null,
        createdBy: user.email,
      },
    });
    return ok(created, 'Tạo cảnh báo hạn mức thành công');
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete alert rule' })
  async remove(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    const existing = await this.prisma.usageAlert.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('Alert not found');
    await this.prisma.usageAlert.update({
      where: { id },
      data: { isDeleted: true },
    });
    return ok(null, 'Đã xóa cảnh báo');
  }

  @Post(':id/test')
  @ApiOperation({ summary: 'Trigger a test notification for alert rule' })
  async test(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    const existing = await this.prisma.usageAlert.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('Alert not found');

    await this.prisma.usageAlert.update({
      where: { id },
      data: { isTriggered: true, lastTriggeredAt: new Date() },
    });

    await this.prisma.notification.create({
      data: {
        userId: user.userId,
        title: `Test Alert (${existing.thresholdPercentage}%)`,
        content: `Kênh cảnh báo ${existing.channel} đang hoạt động bình thường.`,
        type: 'WARNING',
      },
    });

    return ok(null, 'Đã gửi tín hiệu cảnh báo thử nghiệm');
  }
}

@ApiTags('Teams & Organizations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('teams')
export class TeamsController {
  constructor(private readonly prisma: PrismaService) {}

  private async getOrCreateOrg(user: AuthUserPayload) {
    let org = await this.prisma.organization.findFirst({
      where: { ownerId: user.userId, isDeleted: false },
      include: { members: { where: { isDeleted: false } } },
    });
    if (!org) {
      const slug = `org-${user.userId.slice(0, 8)}`;
      org = await this.prisma.organization.create({
        data: {
          name: `${user.email.split('@')[0]}'s Workspace`,
          slug,
          ownerId: user.userId,
          createdBy: user.email,
          members: {
            create: {
              userId: user.userId,
              invitedEmail: user.email,
              role: 'OWNER',
              status: 'ACTIVE',
            },
          },
        },
        include: { members: { where: { isDeleted: false } } },
      });
    }
    return org;
  }

  @Get()
  @ApiOperation({ summary: 'Get current user organization and members' })
  async getMyOrg(@CurrentUser() user: AuthUserPayload) {
    return ok(await this.getOrCreateOrg(user));
  }

  @Post('invite')
  @ApiOperation({ summary: 'Invite a new member to organization' })
  async invite(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: { email: string; role?: string },
  ) {
    const org = await this.getOrCreateOrg(user);
    const invitedEmail = (body.email || '').trim().toLowerCase();
    const linkedUser = await this.prisma.user.findUnique({
      where: { email: invitedEmail },
    });

    const member = await this.prisma.teamMember.upsert({
      where: {
        organizationId_invitedEmail: {
          organizationId: org.id,
          invitedEmail,
        },
      },
      update: {
        role: body.role || 'DEVELOPER',
        status: linkedUser ? 'ACTIVE' : 'PENDING',
        isDeleted: false,
      },
      create: {
        organizationId: org.id,
        userId: linkedUser?.id || null,
        invitedEmail,
        role: body.role || 'DEVELOPER',
        status: linkedUser ? 'ACTIVE' : 'PENDING',
      },
    });
    return ok(member, 'Đã gửi lời mời thành viên');
  }

  @Patch('members/:memberId/role')
  @ApiOperation({ summary: 'Update team member role' })
  async updateRole(
    @Param('memberId') memberId: string,
    @Body() body: { role: string },
  ) {
    const updated = await this.prisma.teamMember.update({
      where: { id: memberId },
      data: { role: body.role },
    });
    return ok(updated, 'Cập nhật quyền thành viên thành công');
  }

  @Delete('members/:memberId')
  @ApiOperation({ summary: 'Remove team member' })
  async removeMember(@Param('memberId') memberId: string) {
    await this.prisma.teamMember.update({
      where: { id: memberId },
      data: { isDeleted: true, status: 'REVOKED' },
    });
    return ok(null, 'Đã xóa thành viên khỏi nhóm');
  }
}
