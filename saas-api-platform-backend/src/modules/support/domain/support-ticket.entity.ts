export const TICKET_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export const TICKET_STATUSES = [
  'OPEN',
  'IN_PROGRESS',
  'WAITING_CUSTOMER',
  'RESOLVED',
  'CLOSED',
] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export interface SupportTicketCommentEntity {
  id: string;
  ticketId: string;
  authorEmail: string;
  authorRole: string;
  body: string;
  isInternal: boolean;
  createdAt: Date;
}

export interface SupportTicketEntity {
  id: string;
  code: string;
  /** The person who opened it. */
  userId: string;
  organizationId: string | null;
  title: string;
  description: string;
  category: string;
  priority: TicketPriority;
  status: TicketStatus;
  assigneeEmail: string | null;
  slaResponseDueAt: Date;
  slaResolutionDueAt: Date;
  firstRespondedAt: Date | null;
  resolvedAt: Date | null;
  waitingSince: Date | null;
  slaBreached: boolean;
  createdAt: Date;
  updatedAt: Date;
  comments?: SupportTicketCommentEntity[];
  user?: { email: string; fullName: string };
  organization?: { name: string } | null;
}
