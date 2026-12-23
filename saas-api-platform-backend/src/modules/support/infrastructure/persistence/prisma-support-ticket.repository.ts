import { Injectable } from '@nestjs/common';
import { MemberStatus, Prisma, UserRole, UserStatus } from '@prisma/client';
import { AuditService } from '../../../../shared/audit/audit.service';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { PrismaService } from '../../../../shared/prisma/prisma.service';
import { NotifierService } from '../../../../shared/realtime/notifier.service';
import {
  CreateSupportTicketRecord,
  ListSupportTicketsFilter,
  SupportTicketRepositoryPort,
  TicketChange,
  TicketChanged,
  TicketScope,
} from '../../application/ports/support-ticket.repository.port';
import { SupportTicketEntity, TICKET_STATUSES } from '../../domain/support-ticket.entity';

const WITH_PEOPLE = {
  user: { select: { email: true, fullName: true } },
  organization: { select: { name: true } },
} satisfies Prisma.SupportTicketInclude;

@Injectable()
export class PrismaSupportTicketRepository implements SupportTicketRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: NotifierService,
    private readonly audit: AuditService,
  ) {}

  create(record: CreateSupportTicketRecord) {
    return this.prisma.$transaction(async (db) => {
      const ticket = await db.supportTicket.create({
        data: record,
        include: { ...WITH_PEOPLE, comments: true },
      });
      const staff = await this.notifier.adminIds(db);
      const notified = staff.filter((id) => id !== record.userId);
      const { code, title } = record;
      const organization = ticket.organization?.name ?? '';
      await this.notifier.store(
        notified,
        'ticket_opened',
        { code, title, organization },
        'INFO',
        db,
      );
      return { ticket, notified };
    });
  }

  change(
    id: string,
    scope: TicketScope,
    actor: AuthUser,
    decide: (ticket: SupportTicketEntity) => TicketChange,
  ): Promise<TicketChanged | null> {
    return this.prisma.$transaction(async (db) => {
      // Two people answering at once must not each act on what the other has changed.
      await db.$queryRaw`SELECT 1 FROM support_tickets WHERE id = ${id}::uuid FOR UPDATE`;
      const before = await db.supportTicket.findFirst({ where: { ...this.within(scope), id } });
      if (!before) return null;

      const { patch, comment, notices = [], audit } = decide(before);
      const added = comment
        ? await db.supportTicketComment.create({ data: { ...comment, ticketId: id } })
        : null;
      const ticket = await db.supportTicket.update({
        where: { id },
        data: patch ?? {},
        include: { ...WITH_PEOPLE, comments: { orderBy: { createdAt: 'asc' } } },
      });
      const notified: string[] = [];
      for (const { to, key } of notices) {
        const people =
          to === 'CUSTOMER' ? [await this.customer(db, ticket)] : await this.staff(db, ticket);
        const others = people.filter((userId) => userId !== actor.userId);
        const params = { code: ticket.code, title: ticket.title };
        await this.notifier.store(others, key, params, 'INFO', db);
        notified.push(...others);
      }
      if (audit) {
        await this.audit.record(
          { ...actor, orgId: ticket.organizationId ?? undefined },
          {
            action: 'TICKET_STATUS_CHANGED',
            resourceType: 'SUPPORT_TICKET',
            resourceId: id,
            description: `${ticket.code}: ${audit.description}`,
          },
          db,
        );
      }
      return { ticket, comment: added, notified: [...new Set(notified)] };
    });
  }

  async findPaginated(filter: ListSupportTicketsFilter) {
    const where: Prisma.SupportTicketWhereInput = {
      ...this.within(filter.scope),
      status: filter.status,
      priority: filter.priority,
    };
    const [items, total] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        include: {
          ...WITH_PEOPLE,
          comments: {
            where: filter.includeInternalNotes ? {} : { isInternal: false },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: filter.page * filter.size,
        take: filter.size,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);
    return { items, total };
  }

  async getSummaryByStatus(scope: TicketScope): Promise<Record<string, number>> {
    const grouped = await this.prisma.supportTicket.groupBy({
      by: ['status'],
      where: this.within(scope),
      _count: { _all: true },
    });
    const none = Object.fromEntries(TICKET_STATUSES.map((status) => [status, 0]));
    return { ...none, ...Object.fromEntries(grouped.map((g) => [g.status, g._count._all])) };
  }

  async isStaff(email: string): Promise<boolean> {
    const where = { email, role: UserRole.ADMIN, status: UserStatus.ACTIVE, isDeleted: false };
    return (await this.prisma.user.count({ where })) > 0;
  }

  private within(scope: TicketScope): Prisma.SupportTicketWhereInput {
    return { isDeleted: false, ...(scope === 'ALL' ? {} : scope) };
  }

  /** The person handling the ticket, or everybody while nobody does. */
  private async staff(
    db: Prisma.TransactionClient,
    { assigneeEmail }: { assigneeEmail: string | null },
  ): Promise<string[]> {
    const admins = await this.notifier.adminIds(db);
    if (!assigneeEmail) return admins;
    const assignee = await db.user.findUnique({
      where: { email: assigneeEmail },
      select: { id: true },
    });
    return assignee && admins.includes(assignee.id) ? [assignee.id] : admins;
  }

  /** The person who asked, or the owner once that person has left the organization. */
  private async customer(
    db: Prisma.TransactionClient,
    { userId, organizationId }: { userId: string; organizationId: string | null },
  ): Promise<string> {
    if (!organizationId) return userId;
    const active = { userId, status: MemberStatus.ACTIVE, isDeleted: false };
    const { ownerId, members } = await db.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { ownerId: true, members: { where: active, select: { id: true } } },
    });
    return members.length ? userId : ownerId;
  }
}
