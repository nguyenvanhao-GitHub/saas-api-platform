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
    return (ALLOWED_TRANSITIONS[from] || []).includes(to);
  }

  static evaluateSlaBreach(
    ticket: Pick<
      SupportTicketEntity,
      'status' | 'slaResponseDueAt' | 'slaResolutionDueAt' | 'firstRespondedAt' | 'resolvedAt'
    >,
    now: Date = new Date(),
  ): { breached: boolean; reason: 'NONE' | 'RESPONSE_SLA' | 'RESOLUTION_SLA' } {
    // Late either way: answered after the deadline, or still unanswered past it.
    const respondedAt = ticket.firstRespondedAt ?? now;
    if (respondedAt.getTime() > ticket.slaResponseDueAt.getTime()) {
      return { breached: true, reason: 'RESPONSE_SLA' };
    }

    const isDone = ticket.status === 'RESOLVED' || ticket.status === 'CLOSED';
    const compareTime = isDone && ticket.resolvedAt ? ticket.resolvedAt : now;
    if (compareTime.getTime() > ticket.slaResolutionDueAt.getTime()) {
      return { breached: true, reason: 'RESOLUTION_SLA' };
    }

    return { breached: false, reason: 'NONE' };
  }
}
