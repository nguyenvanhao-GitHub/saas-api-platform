import { SupportTicketEntity, TicketPriority, TicketStatus } from './support-ticket.entity';

const SLA_MINUTES_BY_PRIORITY: Record<
  TicketPriority,
  { responseMinutes: number; resolutionMinutes: number }
> = {
  URGENT: { responseMinutes: 15, resolutionMinutes: 120 },
  HIGH: { responseMinutes: 60, resolutionMinutes: 240 },
  MEDIUM: { responseMinutes: 240, resolutionMinutes: 720 },
  LOW: { responseMinutes: 480, resolutionMinutes: 1440 },
};

/** What a move to another status changes on the ticket. */
export type TicketMove = Pick<
  SupportTicketEntity,
  | 'status'
  | 'firstRespondedAt'
  | 'resolvedAt'
  | 'waitingSince'
  | 'slaResolutionDueAt'
  | 'slaBreached'
>;

const isDone = (status: TicketStatus) => status === 'RESOLVED' || status === 'CLOSED';

const ALLOWED_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  OPEN: ['IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'],
  WAITING_CUSTOMER: ['IN_PROGRESS', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: ['OPEN'],
};

export class TicketSlaRules {
  static computeDeadlines(
    priority: TicketPriority,
    createdAt: Date = new Date(),
  ): { slaResponseDueAt: Date; slaResolutionDueAt: Date } {
    const policy = SLA_MINUTES_BY_PRIORITY[priority] || SLA_MINUTES_BY_PRIORITY.MEDIUM;
    return {
      slaResponseDueAt: new Date(createdAt.getTime() + policy.responseMinutes * 60_000),
      slaResolutionDueAt: new Date(createdAt.getTime() + policy.resolutionMinutes * 60_000),
    };
  }

  static canTransition(from: TicketStatus, to: TicketStatus): boolean {
    if (from === to) return true;
    return ALLOWED_TRANSITIONS[from].includes(to);
  }

  static nextStatuses(from: TicketStatus): TicketStatus[] {
    return ALLOWED_TRANSITIONS[from];
  }

  /** Where a ticket goes when the customer writes again; null while support has the ball. */
  static statusAfterCustomerReply(status: TicketStatus): TicketStatus | null {
    if (status === 'CLOSED') return 'OPEN';
    return status === 'WAITING_CUSTOMER' || status === 'RESOLVED' ? 'IN_PROGRESS' : null;
  }

  /**
   * Moves a ticket and keeps its clock right: waiting for the customer does not
   * use up the time support has, and a ticket taken up again gets a new deadline.
   */
  static move(
    ticket: Omit<TicketMove, 'status'> &
      Pick<SupportTicketEntity, 'status' | 'priority' | 'slaResponseDueAt'>,
    status: TicketStatus,
    now: Date = new Date(),
  ): TicketMove {
    const reopened = isDone(ticket.status) && !isDone(status);
    const waited =
      ticket.waitingSince && status !== 'WAITING_CUSTOMER'
        ? now.getTime() - ticket.waitingSince.getTime()
        : 0;
    const moved = {
      status,
      firstRespondedAt: ticket.firstRespondedAt ?? (status === 'OPEN' ? null : now),
      resolvedAt: isDone(status) ? (ticket.resolvedAt ?? now) : null,
      waitingSince: status === 'WAITING_CUSTOMER' ? (ticket.waitingSince ?? now) : null,
      slaResolutionDueAt: reopened
        ? TicketSlaRules.computeDeadlines(ticket.priority, now).slaResolutionDueAt
        : new Date(ticket.slaResolutionDueAt.getTime() + waited),
    };
    const { slaResponseDueAt } = ticket;
    const late = TicketSlaRules.evaluateSlaBreach({ ...moved, slaResponseDueAt }, now).breached;
    return { ...moved, slaBreached: ticket.slaBreached || late };
  }

  static evaluateSlaBreach(
    ticket: Pick<
      SupportTicketEntity,
      | 'status'
      | 'slaResponseDueAt'
      | 'slaResolutionDueAt'
      | 'firstRespondedAt'
      | 'resolvedAt'
      | 'waitingSince'
    >,
    now: Date = new Date(),
  ): { breached: boolean; reason: 'NONE' | 'RESPONSE_SLA' | 'RESOLUTION_SLA' } {
    // Late either way: answered after the deadline, or still unanswered past it.
    const respondedAt = ticket.firstRespondedAt ?? now;
    if (respondedAt.getTime() > ticket.slaResponseDueAt.getTime()) {
      return { breached: true, reason: 'RESPONSE_SLA' };
    }

    // The clock stands still once it is solved, and while the customer has to answer.
    const stopped = isDone(ticket.status) ? ticket.resolvedAt : ticket.waitingSince;
    const compareTime = stopped ?? now;
    if (compareTime.getTime() > ticket.slaResolutionDueAt.getTime()) {
      return { breached: true, reason: 'RESOLUTION_SLA' };
    }

    return { breached: false, reason: 'NONE' };
  }
}
