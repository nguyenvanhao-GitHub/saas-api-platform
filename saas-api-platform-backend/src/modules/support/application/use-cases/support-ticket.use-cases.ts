import { HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'crypto';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { hasPermissions } from '../../../../shared/auth/permissions';
import { AppException } from '../../../../shared/http/app-exception';
import { NotificationKey } from '../../../../shared/i18n/notifications';
import { t } from '../../../../shared/i18n/translate';
import { NotifierService } from '../../../../shared/realtime/notifier.service';
import {
  SupportTicketEntity,
  TicketPriority,
  TicketStatus,
} from '../../domain/support-ticket.entity';
import { TicketSlaRules } from '../../domain/ticket-sla.rules';
import {
  SUPPORT_TICKET_REPOSITORY,
  SupportTicketRepositoryPort,
  TicketScope,
} from '../ports/support-ticket.repository.port';

const STATUS_NOTICES: Record<TicketStatus, NotificationKey> = {
  OPEN: 'ticket_reopened',
  IN_PROGRESS: 'ticket_in_progress',
  WAITING_CUSTOMER: 'ticket_waiting',
  RESOLVED: 'ticket_resolved',
  CLOSED: 'ticket_closed',
};

export const isSupportStaff = (user: AuthUser) => hasPermissions(user, ['ticket:transition']);

/** Members see their own tickets, those who run the organization all of its tickets. */
function scopeOf(user: AuthUser): TicketScope {
  if (isSupportStaff(user)) return 'ALL';
  const organizationId = user.orgId;
  return hasPermissions(user, ['ticket:manage'])
    ? { organizationId }
    : { organizationId, userId: user.userId };
}

@Injectable()
export class CreateSupportTicketUseCase {
  constructor(
    @Inject(SUPPORT_TICKET_REPOSITORY)
    private readonly repo: SupportTicketRepositoryPort,
    private readonly notifier: NotifierService,
  ) {}

  async execute(
    user: AuthUser,
    cmd: { title: string; description: string; category?: string; priority?: TicketPriority },
  ): Promise<SupportTicketEntity> {
    const priority: TicketPriority = cmd.priority ?? 'MEDIUM';
    const now = new Date();
    const { ticket, notified } = await this.repo.create({
      code: `ITSM-${now.getUTCFullYear()}-${String(now.getTime()).slice(-7)}${randomInt(100, 1000)}`,
      userId: user.userId,
      organizationId: user.orgId,
      title: cmd.title.trim(),
      description: cmd.description.trim(),
      category: (cmd.category || 'API_GATEWAY').trim().toUpperCase(),
      priority,
      ...TicketSlaRules.computeDeadlines(priority, now),
    });
    this.notifier.announce([user.userId, ...notified], {
      event: 'ticket:created',
      ticketCode: ticket.code,
    });
    return ticket;
  }
}

@Injectable()
export class TransitionTicketStatusUseCase {
  constructor(
    @Inject(SUPPORT_TICKET_REPOSITORY)
    private readonly repo: SupportTicketRepositoryPort,
    private readonly notifier: NotifierService,
  ) {}

  async execute(
    staff: AuthUser,
    cmd: { ticketId: string; nextStatus: TicketStatus; assigneeEmail?: string },
  ): Promise<SupportTicketEntity> {
    if (cmd.assigneeEmail && !(await this.repo.isStaff(cmd.assigneeEmail))) {
      throw new AppException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'TICKET_ASSIGNEE_NOT_STAFF',
        t('ticket.assignee_not_staff'),
      );
    }
    const to = cmd.nextStatus;
    const changed = await this.repo.change(cmd.ticketId, 'ALL', staff, (ticket) => {
      const from = ticket.status;
      if (!TicketSlaRules.canTransition(from, to)) {
        throw new AppException(
          HttpStatus.UNPROCESSABLE_ENTITY,
          'TICKET_INVALID_TRANSITION',
          t('ticket.invalid_transition', {
            from: t(`ticket.status.${from}`),
            to: t(`ticket.status.${to}`),
          }),
        );
      }
      // Whoever picks a ticket up first handles it, unless it is given to somebody.
      const assigneeEmail = cmd.assigneeEmail ?? ticket.assigneeEmail ?? staff.email;
      if (from === to) return { patch: { assigneeEmail } };
      return {
        patch: { ...TicketSlaRules.move(ticket, to), assigneeEmail },
        notices: [{ to: 'CUSTOMER', key: STATUS_NOTICES[to] }],
        audit: { description: `${from} -> ${to}` },
      };
    });
    if (!changed) throw new NotFoundException(t('ticket.not_found'));

    const { ticket, notified } = changed;
    this.notifier.announce([ticket.userId, ...notified.filter((id) => id !== ticket.userId)], {
      event: 'ticket:transitioned',
      ticketCode: ticket.code,
      status: ticket.status,
    });
    return ticket;
  }
}

@Injectable()
export class ListSupportTicketsUseCase {
  constructor(
    @Inject(SUPPORT_TICKET_REPOSITORY)
    private readonly repo: SupportTicketRepositoryPort,
  ) {}

  async execute(
    user: AuthUser,
    query: { status?: TicketStatus; priority?: TicketPriority; page: number; size: number },
  ) {
    const scope = scopeOf(user);
    const includeInternalNotes = isSupportStaff(user);
    const [{ items, total }, summary] = await Promise.all([
      this.repo.findPaginated({ ...query, scope, includeInternalNotes }),
      this.repo.getSummaryByStatus(scope),
    ]);
    return { items, total, summary };
  }
}

@Injectable()
export class AddTicketCommentUseCase {
  constructor(
    @Inject(SUPPORT_TICKET_REPOSITORY)
    private readonly repo: SupportTicketRepositoryPort,
    private readonly notifier: NotifierService,
  ) {}

  /**
   * Customers comment on the tickets they can see and never write internal
   * notes. What they write takes a waiting, solved or closed ticket up again.
   */
  async execute(author: AuthUser, cmd: { ticketId: string; body: string; isInternal?: boolean }) {
    const changed = await this.repo.change(cmd.ticketId, scopeOf(author), author, (ticket) => {
      // Staff who asked for help themselves are the customer of that ticket.
      const isStaff = isSupportStaff(author) && ticket.userId !== author.userId;
      const isInternal = isSupportStaff(author) && Boolean(cmd.isInternal);
      const comment = {
        authorEmail: author.email,
        authorRole: author.role,
        body: cmd.body.trim(),
        isInternal,
      };
      if (isInternal) return { comment };
      if (isStaff) {
        // The first answer the customer can read is the response the SLA promises.
        const firstRespondedAt = ticket.firstRespondedAt ?? new Date();
        const late = TicketSlaRules.evaluateSlaBreach({ ...ticket, firstRespondedAt }).breached;
        return {
          comment,
          patch: {
            firstRespondedAt,
            slaBreached: ticket.slaBreached || late,
            assigneeEmail: ticket.assigneeEmail ?? author.email,
          },
          notices: [{ to: 'CUSTOMER', key: 'ticket_reply' }],
        };
      }
      const status = TicketSlaRules.statusAfterCustomerReply(ticket.status);
      return {
        comment,
        patch: status ? TicketSlaRules.move(ticket, status) : undefined,
        notices: [{ to: 'STAFF', key: 'ticket_customer_reply' }],
        audit: status ? { description: `${ticket.status} -> ${status}` } : undefined,
      };
    });
    if (!changed?.comment) throw new NotFoundException(t('ticket.not_found'));

    this.notifier.announce(changed.notified, {
      event: 'ticket:replied',
      ticketCode: changed.ticket.code,
    });
    return changed.comment;
  }
}
