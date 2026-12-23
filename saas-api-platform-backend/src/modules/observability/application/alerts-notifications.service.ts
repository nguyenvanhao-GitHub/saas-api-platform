import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../../../shared/auth/auth-user';
import { toPageResponse } from '../../../shared/http/api-response';
import { PaginationQueryDto } from '../../../shared/http/pagination.dto';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RealtimeGateway } from '../../../shared/realtime/realtime.gateway';
import {
  CreateUsageAlertDto,
  ListAuditLogsQuery,
} from '../presentation/http/dto/observability.dto';
import { t } from '../../../shared/i18n/translate';
import { localizeNotification, notificationContent } from '../../../shared/i18n/notifications';

@Injectable()
export class AlertsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  list(user: AuthUser) {
    return this.prisma.usageAlert.findMany({
      where: { organizationId: user.orgId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
  }

  create(user: AuthUser, dto: CreateUsageAlertDto) {
    return this.prisma.usageAlert.create({
      data: {
        organizationId: user.orgId,
        userId: user.userId,
        thresholdPercentage: dto.thresholdPercentage,
        channel: dto.channel,
        destination: dto.destination ?? null,
        createdBy: user.email,
      },
    });
  }

  async remove(user: AuthUser, id: string): Promise<void> {
    await this.findOwned(user, id);
    await this.prisma.usageAlert.update({ where: { id }, data: { isDeleted: true } });
  }

  async sendTest(user: AuthUser, id: string): Promise<void> {
    const alert = await this.findOwned(user, id);
    // The rule itself is left alone: marking it as fired would keep the real alert
    // silent for the rest of the month.
    await this.prisma.notification.create({
      data: {
        userId: user.userId,
        ...notificationContent('alert_test', { threshold: alert.thresholdPercentage }),
        type: 'WARNING',
      },
    });
    this.realtime.emitNotification(user.userId, { event: 'alert:test', alertId: id });
  }

  private async findOwned(user: AuthUser, id: string) {
    const alert = await this.prisma.usageAlert.findFirst({
      where: { id, organizationId: user.orgId, isDeleted: false },
    });
    if (!alert) throw new NotFoundException(t('obs.alert_not_found'));
    return alert;
  }
}

/** Bookkeeping of the email copy, of no use to the reader. */
const NOT_SHOWN = { emailNextAt: true, emailAttempts: true, emailedAt: true } as const;

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthUser, query: PaginationQueryDto) {
    const where = { userId: user.userId, isDeleted: false };
    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        omit: NOT_SHOWN,
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: query.size,
      }),
      this.prisma.notification.count({ where }),
    ]);
    const content = items.map((item) => localizeNotification(item));
    return toPageResponse(content, total, query.page, query.size);
  }

  unreadCount(user: AuthUser) {
    return this.prisma.notification.count({
      where: { userId: user.userId, isRead: false, isDeleted: false },
    });
  }

  async markRead(user: AuthUser, id: string) {
    const item = await this.prisma.notification.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!item) throw new NotFoundException(t('obs.notification_not_found'));
    const updated = await this.prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
      omit: NOT_SHOWN,
    });
    return localizeNotification(updated);
  }

  async markAllRead(user: AuthUser): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId: user.userId, isRead: false, isDeleted: false },
      data: { isRead: true, readAt: new Date() },
    });
  }
}

const AUDIT_FIELDS = {
  id: true,
  organizationId: true,
  userId: true,
  userEmail: true,
  action: true,
  resourceType: true,
  resourceId: true,
  description: true,
  clientIp: true,
  userAgent: true,
  createdAt: true,
} satisfies Prisma.AuditLogSelect;

@Injectable()
export class AuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  /** The whole platform, for its administrators. */
  list(query: ListAuditLogsQuery) {
    return this.page(query, {});
  }

  /**
   * One organization, for those who run it. Entries by somebody who was never a member
   * are the platform's: what was done is shown, not who did it from where.
   */
  async listOrganization({ orgId }: AuthUser, query: ListAuditLogsQuery) {
    const page = await this.page(query, { organizationId: orgId });
    const people = page.content.flatMap(({ userId }) => userId ?? []);
    const members = await this.prisma.teamMember.findMany({
      where: { organizationId: orgId, userId: { in: people } },
      select: { userId: true },
    });
    const known = new Set(members.map(({ userId }) => userId));
    const content = page.content.map((entry) =>
      entry.userId && !known.has(entry.userId)
        ? { ...entry, userId: null, userEmail: null, clientIp: null, userAgent: null }
        : entry,
    );
    return { ...page, content };
  }

  private async page(query: ListAuditLogsQuery, scope: Prisma.AuditLogWhereInput) {
    const contains = { contains: query.search, mode: 'insensitive' as const };
    const where: Prisma.AuditLogWhereInput = {
      ...scope,
      isDeleted: false,
      action: query.action,
      ...(query.search ? { OR: [{ userEmail: contains }, { description: contains }] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        select: AUDIT_FIELDS,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: query.skip,
        take: query.size,
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return toPageResponse(items, total, query.page, query.size);
  }
}
