import { Injectable } from '@nestjs/common';
import { MemberStatus, Prisma, UserRole, UserStatus } from '@prisma/client';
import { notificationContent, NotificationKey } from '../i18n/notifications';
import { MessageParams } from '../i18n/translate';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from './realtime.gateway';

export type NotificationType = 'INFO' | 'SUCCESS' | 'WARNING' | 'BILLING';

/** Notifications for several people at once. Store inside the transaction, announce after it. */
@Injectable()
export class NotifierService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) {}

  /** The people who run the platform: they handle payments, tickets and customers. */
  async adminIds(db: Prisma.TransactionClient = this.prisma): Promise<string[]> {
    const admins = await db.user.findMany({
      where: { role: UserRole.ADMIN, status: UserStatus.ACTIVE, isDeleted: false },
      select: { id: true },
    });
    return admins.map(({ id }) => id);
  }

  /** `userId` while they belong to the organization, its owner once they have left. */
  async memberOrOwner(
    organizationId: string,
    userId: string,
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<string> {
    const { ownerId, members } = await db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: {
        ownerId: true,
        members: {
          where: { userId, status: MemberStatus.ACTIVE, isDeleted: false },
          select: { id: true },
        },
      },
    });
    return members.length ? userId : ownerId;
  }

  async store(
    userIds: string[],
    key: NotificationKey,
    params: MessageParams,
    type: NotificationType = 'INFO',
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await db.notification.createMany({
      data: userIds.map((userId) => ({ userId, ...notificationContent(key, params), type })),
    });
  }

  announce(userIds: string[], payload: Record<string, unknown>): void {
    for (const userId of userIds) this.realtime.emitNotification(userId, payload);
  }
}
