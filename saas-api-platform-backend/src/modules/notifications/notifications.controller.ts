import {
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthUserPayload,
  CurrentUser,
  JwtAuthGuard,
} from '../../core/auth/auth-guards';
import { ok, toPageResponse } from '../../core/http/api-response';
import { PrismaService } from '../../core/prisma/prisma.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('me')
  @ApiOperation({ summary: 'List current user notifications (paginated)' })
  async getMyNotifications(
    @CurrentUser() user: AuthUserPayload,
    @Query('page') page = '0',
    @Query('size') size = '20',
  ) {
    const p = Math.max(0, Number(page) || 0);
    const s = Math.max(1, Number(size) || 20);
    const where = { userId: user.userId, isDeleted: false };
    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: p * s,
        take: s,
      }),
      this.prisma.notification.count({ where }),
    ]);
    return ok(toPageResponse(items, total, p, s));
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Count unread notifications' })
  async unreadCount(@CurrentUser() user: AuthUserPayload) {
    const unreadCount = await this.prisma.notification.count({
      where: { userId: user.userId, isRead: false, isDeleted: false },
    });
    return ok({ unreadCount });
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark single notification as read' })
  async markRead(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
  ) {
    const item = await this.prisma.notification.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!item) throw new NotFoundException('Notification not found');

    const updated = await this.prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });
    return ok(updated);
  }

  @Post('read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  async markAllRead(@CurrentUser() user: AuthUserPayload) {
    await this.prisma.notification.updateMany({
      where: { userId: user.userId, isRead: false, isDeleted: false },
      data: { isRead: true, readAt: new Date() },
    });
    return ok(null, 'Đã đánh dấu đọc toàn bộ thông báo');
  }
}
