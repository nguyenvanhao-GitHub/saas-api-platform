import { HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'crypto';
import { AppException } from '../../../../shared/http/app-exception';
import { RealtimeGateway } from '../../../../shared/realtime/realtime.gateway';
import {
  SupportTicketEntity,
  TicketPriority,
  TicketStatus,
} from '../../domain/support-ticket.entity';
import { TicketSlaRules } from '../../domain/ticket-sla.rules';
import {
  SUPPORT_TICKET_REPOSITORY,
  SupportTicketRepositoryPort,
} from '../ports/support-ticket.repository.port';
import { t } from '../../../../shared/i18n/translate';

@Injectable()
export class CreateSupportTicketUseCase {
  constructor(
    @Inject(SUPPORT_TICKET_REPOSITORY)
    private readonly repo: SupportTicketRepositoryPort,
    private readonly events: RealtimeGateway,
  ) {}

  async execute(cmd: {
    userId: string;
    title: string;
    description: string;
    category?: string;
    priority?: TicketPriority;
  }): Promise<SupportTicketEntity> {
    const priority: TicketPriority = cmd.priority || 'MEDIUM';
    const now = new Date();
    const { slaResponseDueAt, slaResolutionDueAt } = TicketSlaRules.computeDeadlines(priority, now);

    const code = `ITSM-${now.getFullYear()}-${String(Date.now()).slice(-7)}${randomInt(100, 999)}`;
    const ticket = await this.repo.create({
      code,
      userId: cmd.userId,
      title: cmd.title.trim(),
      description: cmd.description.trim(),
      category: (cmd.category || 'API_GATEWAY').trim().toUpperCase(),
      priority,
      slaResponseDueAt,
      slaResolutionDueAt,
    });

    this.events.emitNotification(cmd.userId, {
      event: 'ticket:created',
      ticketCode: ticket.code,
      priority: ticket.priority,
      slaResolutionDueAt: ticket.slaResolutionDueAt.toISOString(),
    });

    return ticket;
  }
}

@Injectable()
export class TransitionTicketStatusUseCase {
  constructor(
    @Inject(SUPPORT_TICKET_REPOSITORY)
    private readonly repo: SupportTicketRepositoryPort,
    private readonly events: RealtimeGateway,
  ) {}

  async execute(cmd: {
    ticketId: string;
    nextStatus: TicketStatus;
    assigneeEmail?: string;
  }): Promise<SupportTicketEntity> {
    const existing = await this.repo.findById(cmd.ticketId);
    if (!existing) {
      throw new NotFoundException(t('ticket.not_found'));
    }

    if (!TicketSlaRules.canTransition(existing.status, cmd.nextStatus)) {
      throw new AppException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'TICKET_INVALID_TRANSITION',
        t('ticket.invalid_transition', { from: existing.status, to: cmd.nextStatus }),
      );
    }

    const now = new Date();
    const firstRespondedAt =
      existing.firstRespondedAt ?? (cmd.nextStatus !== 'OPEN' ? now : undefined);
    const resolvedAt =
      cmd.nextStatus === 'RESOLVED' || cmd.nextStatus === 'CLOSED'
        ? (existing.resolvedAt ?? now)
        : cmd.nextStatus === 'OPEN'
          ? null
          : existing.resolvedAt;

    const slaEval = TicketSlaRules.evaluateSlaBreach(
      {
        status: cmd.nextStatus,
        slaResponseDueAt: existing.slaResponseDueAt,
        slaResolutionDueAt: existing.slaResolutionDueAt,
        firstRespondedAt: firstRespondedAt ?? null,
        resolvedAt: resolvedAt ?? null,
      },
      now,
    );

    const updated = await this.repo.updateTransition(existing.id, {
      status: cmd.nextStatus,
      assigneeEmail: cmd.assigneeEmail ?? existing.assigneeEmail,
      ...(firstRespondedAt ? { firstRespondedAt } : {}),
      resolvedAt,
      slaBreached: slaEval.breached,
    });

    this.events.emitNotification(existing.userId, {
      event: 'ticket:transitioned',
      ticketCode: updated.code,
      status: updated.status,
      slaBreached: updated.slaBreached,
    });

    return updated;
  }
}

@Injectable()
export class ListSupportTicketsUseCase {
  constructor(
    @Inject(SUPPORT_TICKET_REPOSITORY)
    private readonly repo: SupportTicketRepositoryPort,
  ) {}

  async execute(params: {
    userId?: string;
    status?: TicketStatus;
    priority?: TicketPriority;
    includeInternalNotes?: boolean;
    page?: number;
    size?: number;
  }) {
    const page = Math.max(0, Number(params.page) || 0);
    const size = Math.min(100, Math.max(1, Number(params.size) || 20));
    const [result, summary] = await Promise.all([
      this.repo.findPaginated({
        userId: params.userId,
        status: params.status,
        priority: params.priority,
        // Hidden unless the caller says otherwise, so a new caller cannot leak them.
        includeInternalNotes: params.includeInternalNotes ?? false,
        page,
        size,
      }),
      this.repo.getSummaryByStatus(params.userId),
    ]);

    // The stored flag only moves with a transition. A ticket nobody touched is late
    // from the moment its deadline passes, so that is worked out when it is read.
    const now = new Date();
    const items = result.items.map((ticket) => ({
      ...ticket,
      slaBreached: ticket.slaBreached || TicketSlaRules.evaluateSlaBreach(ticket, now).breached,
    }));
    return { items, total: result.total, page, size, summary };
  }
}

@Injectable()
export class AddTicketCommentUseCase {
  constructor(
    @Inject(SUPPORT_TICKET_REPOSITORY)
    private readonly repo: SupportTicketRepositoryPort,
    private readonly events: RealtimeGateway,
  ) {}

  /**
   * Customers may only comment on their own tickets and can never post
   * internal notes; staff (`canModerate`) may do both.
   */
  async execute(cmd: {
    ticketId: string;
    author: { userId: string; email: string; role: string; canModerate: boolean };
    body: string;
    isInternal?: boolean;
  }) {
    const ticket = await this.repo.findById(cmd.ticketId);
    if (!ticket || (!cmd.author.canModerate && ticket.userId !== cmd.author.userId)) {
      throw new NotFoundException(t('ticket.not_found'));
    }
    const isInternal = cmd.author.canModerate && Boolean(cmd.isInternal);
    const answers = cmd.author.canModerate && !isInternal && ticket.userId !== cmd.author.userId;
    const comment = await this.repo.addComment(
      {
        ticketId: ticket.id,
        authorEmail: cmd.author.email,
        authorRole: cmd.author.role,
        body: cmd.body.trim(),
        isInternal,
      },
      answers ? { userId: ticket.userId, code: ticket.code, title: ticket.title } : undefined,
    );
    // The first answer the customer can read is the response the SLA promises.
    if (answers && !ticket.firstRespondedAt) {
      const firstRespondedAt = comment.createdAt;
      const sla = TicketSlaRules.evaluateSlaBreach({ ...ticket, firstRespondedAt });
      await this.repo.updateTransition(ticket.id, {
        status: ticket.status,
        firstRespondedAt,
        slaBreached: ticket.slaBreached || sla.breached,
      });
    }
    if (answers) {
      this.events.emitNotification(ticket.userId, {
        event: 'ticket:replied',
        ticketCode: ticket.code,
      });
    }
    return comment;
  }
}
