import {
  SupportTicketCommentEntity,
  SupportTicketEntity,
  TicketPriority,
  TicketStatus,
} from '../../domain/support-ticket.entity';

export const SUPPORT_TICKET_REPOSITORY = Symbol('SUPPORT_TICKET_REPOSITORY');

export interface CreateSupportTicketRecord {
  code: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  priority: TicketPriority;
  slaResponseDueAt: Date;
  slaResolutionDueAt: Date;
}

export interface ListSupportTicketsFilter {
  userId?: string;
  status?: TicketStatus;
  priority?: TicketPriority;
  /** Staff only. Internal notes must never reach the customer who opened the ticket. */
  includeInternalNotes: boolean;
  page: number;
  size: number;
}

export interface SupportTicketRepositoryPort {
  create(record: CreateSupportTicketRecord): Promise<SupportTicketEntity>;
  findById(id: string): Promise<SupportTicketEntity | null>;
  findPaginated(
    filter: ListSupportTicketsFilter,
  ): Promise<{ items: SupportTicketEntity[]; total: number }>;
  updateTransition(
    id: string,
    patch: {
      status: TicketStatus;
      assigneeEmail?: string | null;
      firstRespondedAt?: Date;
      resolvedAt?: Date | null;
      slaBreached: boolean;
    },
  ): Promise<SupportTicketEntity>;
  /** `notify` is told about the reply together with it, or not at all. */
  addComment(
    data: {
      ticketId: string;
      authorEmail: string;
      authorRole: string;
      body: string;
      isInternal: boolean;
    },
    notify?: { userId: string; code: string; title: string },
  ): Promise<SupportTicketCommentEntity>;
  getSummaryByStatus(userId?: string): Promise<Record<string, number>>;
}
