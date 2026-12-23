import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { PageDto } from '../../../../../shared/http/openapi';
import {
  SupportTicketCommentEntity,
  SupportTicketEntity,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  TicketPriority,
  TicketStatus,
} from '../../../domain/support-ticket.entity';
import { TicketSlaRules } from '../../../domain/ticket-sla.rules';

export class TicketCommentResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ description: 'Written by the support team' })
  fromStaff!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'dev@acme.test',
    description: 'Null when support staff wrote it and the reader is a customer',
  })
  authorEmail!: string | null;

  @ApiProperty()
  body!: string;

  @ApiProperty({ description: 'Seen by support staff only' })
  isInternal!: boolean;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  static of(comment: SupportTicketCommentEntity, forStaff: boolean): TicketCommentResponse {
    const { id, body, isInternal, createdAt } = comment;
    const fromStaff = comment.authorRole === UserRole.ADMIN;
    const authorEmail = forStaff || !fromStaff ? comment.authorEmail : null;
    return { id, fromStaff, authorEmail, body, isInternal, createdAt };
  }
}

export class SupportTicketResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'ITSM-2026-1234567890' })
  code!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ example: 'API_GATEWAY' })
  category!: string;

  @ApiProperty({ enum: TICKET_PRIORITIES })
  priority!: TicketPriority;

  @ApiProperty({ enum: TICKET_STATUSES })
  status!: TicketStatus;

  @ApiProperty({
    enum: TICKET_STATUSES,
    isArray: true,
    description: 'Where support staff can move the ticket; empty for customers',
  })
  nextStatuses!: TicketStatus[];

  @ApiProperty({ type: String, nullable: true, description: 'Staff only' })
  assigneeEmail!: string | null;

  @ApiProperty({ example: 'dev@acme.test', description: 'Who opened the ticket' })
  requesterEmail!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Acme' })
  organizationName!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  slaResponseDueAt!: Date;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'Moves on by the time the ticket waited for the customer',
  })
  slaResolutionDueAt!: Date;

  @ApiProperty({ description: 'Answered or solved late, or still not done after the deadline' })
  slaBreached!: boolean;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  firstRespondedAt!: Date | null;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  resolvedAt!: Date | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;

  @ApiProperty({ type: [TicketCommentResponse] })
  comments!: TicketCommentResponse[];

  static of(ticket: SupportTicketEntity, forStaff: boolean): SupportTicketResponse {
    const { id, code, title, description, category, priority, status } = ticket;
    const { slaResponseDueAt, slaResolutionDueAt, firstRespondedAt, resolvedAt } = ticket;
    return {
      ...{ id, code, title, description, category, priority, status },
      nextStatuses: forStaff ? TicketSlaRules.nextStatuses(status) : [],
      assigneeEmail: forStaff ? ticket.assigneeEmail : null,
      requesterEmail: ticket.user?.email ?? '',
      organizationName: ticket.organization?.name ?? null,
      ...{ slaResponseDueAt, slaResolutionDueAt, firstRespondedAt, resolvedAt },
      // The stored flag only moves with the ticket. One that nobody touched is late
      // from the moment its deadline passes, so that is worked out when it is read.
      slaBreached: ticket.slaBreached || TicketSlaRules.evaluateSlaBreach(ticket).breached,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
      comments: (ticket.comments ?? []).map((c) => TicketCommentResponse.of(c, forStaff)),
    };
  }
}

export class SupportTicketPageResponse extends PageDto {
  @ApiProperty({ type: [SupportTicketResponse] })
  content!: SupportTicketResponse[];

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'integer' },
    example: { OPEN: 2, IN_PROGRESS: 1, WAITING_CUSTOMER: 0, RESOLVED: 5, CLOSED: 12 },
    description: 'Tickets per status, whatever the filter',
  })
  summary!: Record<TicketStatus, number>;
}
