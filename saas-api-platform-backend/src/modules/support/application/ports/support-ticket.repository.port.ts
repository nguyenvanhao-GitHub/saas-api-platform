import { AuthUser } from '../../../../shared/auth/auth-user';
import { NotificationKey } from '../../../../shared/i18n/notifications';
import {
  SupportTicketCommentEntity,
  SupportTicketEntity,
  TicketPriority,
  TicketStatus,
} from '../../domain/support-ticket.entity';
import { TicketMove } from '../../domain/ticket-sla.rules';

export const SUPPORT_TICKET_REPOSITORY = Symbol('SUPPORT_TICKET_REPOSITORY');

/** Which tickets somebody may see: staff all of them, customers those of their organization. */
export type TicketScope = 'ALL' | { organizationId: string; userId?: string };

export interface CreateSupportTicketRecord {
  code: string;
  userId: string;
  organizationId: string;
  title: string;
  description: string;
  category: string;
  priority: TicketPriority;
  slaResponseDueAt: Date;
  slaResolutionDueAt: Date;
}

export interface ListSupportTicketsFilter {
  scope: TicketScope;
  status?: TicketStatus;
  priority?: TicketPriority;
  /** Staff only. Internal notes must never reach the customer who opened the ticket. */
  includeInternalNotes: boolean;
  page: number;
  size: number;
}

/** Who hears of a change: the customer who asked, or the people who answer. */
export interface TicketNotice {
  to: 'CUSTOMER' | 'STAFF';
  key: NotificationKey;
}

export interface TicketChange {
  patch?: Partial<TicketMove> & { assigneeEmail?: string };
  comment?: Omit<SupportTicketCommentEntity, 'id' | 'ticketId' | 'createdAt'>;
  notices?: TicketNotice[];
  /** Set for a move worth keeping in the audit trail. */
  audit?: { description: string };
}

export interface TicketChanged {
  ticket: SupportTicketEntity;
  comment: SupportTicketCommentEntity | null;
  /** The users a notification was stored for. */
  notified: string[];
}

export interface SupportTicketRepositoryPort {
  /** Stores the ticket and tells the staff, together or not at all. */
  create(
    record: CreateSupportTicketRecord,
  ): Promise<{ ticket: SupportTicketEntity; notified: string[] }>;
  /**
   * Locks the ticket and applies what `decide` makes of it, together with the
   * notifications and the audit entry. Null when `scope` has no such ticket.
   */
  change(
    id: string,
    scope: TicketScope,
    actor: AuthUser,
    decide: (ticket: SupportTicketEntity) => TicketChange,
  ): Promise<TicketChanged | null>;
  findPaginated(
    filter: ListSupportTicketsFilter,
  ): Promise<{ items: SupportTicketEntity[]; total: number }>;
  getSummaryByStatus(scope: TicketScope): Promise<Record<string, number>>;
  isStaff(email: string): Promise<boolean>;
}
