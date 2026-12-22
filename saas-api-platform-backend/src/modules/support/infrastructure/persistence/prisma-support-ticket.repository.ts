import { Prisma, SupportTicket, SupportTicketComment } from '@prisma/client';
import { Injectable } from '@nestjs/common';
import { notificationContent } from '../../../../shared/i18n/notifications';
import { PrismaService } from '../../../../shared/prisma/prisma.service';
import {
  SupportTicketCommentEntity,
  SupportTicketEntity,
  TicketPriority,
  TicketStatus,
} from '../../domain/support-ticket.entity';
import {
  CreateSupportTicketRecord,
  ListSupportTicketsFilter,
  SupportTicketRepositoryPort,
} from '../../application/ports/support-ticket.repository.port';

@Injectable()
export class PrismaSupportTicketRepository implements SupportTicketRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  private toEntity(
    row: SupportTicket & { comments?: SupportTicketComment[] },
  ): SupportTicketEntity {
    return {
      ...row,
      priority: row.priority as TicketPriority,
      status: row.status as TicketStatus,
    };
  }

  async create(record: CreateSupportTicketRecord): Promise<SupportTicketEntity> {
    const created = await this.prisma.supportTicket.create({
      data: {
        code: record.code,
        userId: record.userId,
        title: record.title,
        description: record.description,
        category: record.category,
        priority: record.priority,
        status: 'OPEN',
        slaResponseDueAt: record.slaResponseDueAt,
        slaResolutionDueAt: record.slaResolutionDueAt,
      },
      include: { comments: true },
    });
    return this.toEntity(created);
  }

  async findById(id: string): Promise<SupportTicketEntity | null> {
    const found = await this.prisma.supportTicket.findFirst({
      where: { id, isDeleted: false },
      include: { comments: { orderBy: { createdAt: 'asc' } } },
    });
    return found ? this.toEntity(found) : null;
  }

  async findPaginated(
    filter: ListSupportTicketsFilter,
  ): Promise<{ items: SupportTicketEntity[]; total: number }> {
    const where: Prisma.SupportTicketWhereInput = { isDeleted: false };
    if (filter.userId) where.userId = filter.userId;
    if (filter.status) where.status = filter.status;
    if (filter.priority) where.priority = filter.priority;

    const [rows, total] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        include: {
          comments: {
            where: filter.includeInternalNotes ? {} : { isInternal: false },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: filter.page * filter.size,
        take: filter.size,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);

    return { items: rows.map((r) => this.toEntity(r)), total };
  }

  async updateTransition(
    id: string,
    patch: {
      status: TicketStatus;
      assigneeEmail?: string | null;
      firstRespondedAt?: Date;
      resolvedAt?: Date | null;
      slaBreached: boolean;
    },
  ): Promise<SupportTicketEntity> {
    const updated = await this.prisma.supportTicket.update({
      where: { id },
      data: {
        status: patch.status,
        ...(patch.assigneeEmail !== undefined ? { assigneeEmail: patch.assigneeEmail } : {}),
        ...(patch.firstRespondedAt !== undefined
          ? { firstRespondedAt: patch.firstRespondedAt }
          : {}),
        ...(patch.resolvedAt !== undefined ? { resolvedAt: patch.resolvedAt } : {}),
        slaBreached: patch.slaBreached,
      },
      include: { comments: { orderBy: { createdAt: 'asc' } } },
    });
    return this.toEntity(updated);
  }

  async addComment(
    data: {
      ticketId: string;
      authorEmail: string;
      authorRole: string;
      body: string;
      isInternal: boolean;
    },
    notify?: { userId: string; code: string; title: string },
  ): Promise<SupportTicketCommentEntity> {
    return this.prisma.$transaction(async (db) => {
      const comment = await db.supportTicketComment.create({ data });
      if (notify) {
        const { userId, code, title } = notify;
        await db.notification.create({
          data: { userId, ...notificationContent('ticket_reply', { code, title }), type: 'INFO' },
        });
      }
      return comment;
    });
  }

  async getSummaryByStatus(userId?: string): Promise<Record<string, number>> {
    const grouped = await this.prisma.supportTicket.groupBy({
      by: ['status'],
      where: { isDeleted: false, ...(userId ? { userId } : {}) },
      _count: { _all: true },
    });
    const out: Record<string, number> = {
      OPEN: 0,
      IN_PROGRESS: 0,
      WAITING_CUSTOMER: 0,
      RESOLVED: 0,
      CLOSED: 0,
    };
    for (const g of grouped) {
      out[g.status] = g._count._all;
    }
    return out;
  }
}
