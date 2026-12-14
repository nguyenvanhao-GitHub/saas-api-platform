export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type TicketStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'WAITING_CUSTOMER'
  | 'RESOLVED'
  | 'CLOSED';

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
  userId: string;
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
  slaBreached: boolean;
  createdAt: Date;
  updatedAt: Date;
  comments?: SupportTicketCommentEntity[];
}
