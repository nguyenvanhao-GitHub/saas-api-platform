import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { GatewayEventsGateway } from '../../../../core/events/gateway-events.gateway';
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

@Injectable()
export class CreateSupportTicketUseCase {
  constructor(
    @Inject(SUPPORT_TICKET_REPOSITORY)
    private readonly repo: SupportTicketRepositoryPort,
    private readonly events: GatewayEventsGateway,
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
    const { slaResponseDueAt, slaResolutionDueAt } =
      TicketSlaRules.computeDeadlines(priority, now);

    const code = `ITSM-${now.getFullYear()}-${String(Date.now()).slice(-5)}`;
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
    private readonly events: GatewayEventsGateway,
  ) {}

  async execute(cmd: {
    ticketId: string;
    nextStatus: TicketStatus;
    assigneeEmail?: string;
  }): Promise<SupportTicketEntity> {
    const existing = await this.repo.findById(cmd.ticketId);
    if (!existing) {
      throw new NotFoundException(`Support ticket ${cmd.ticketId} not found`);
    }

    if (!TicketSlaRules.canTransition(existing.status, cmd.nextStatus)) {
      throw new BadRequestException(
        `Invalid workflow transition from ${existing.status} to ${cmd.nextStatus}`,
      );
    }

    const now = new Date();
    const firstRespondedAt =
      existing.firstRespondedAt ??
      (cmd.nextStatus !== 'OPEN' ? now : undefined);
    const resolvedAt =
      cmd.nextStatus === 'RESOLVED' || cmd.nextStatus === 'CLOSED'
        ? existing.resolvedAt ?? now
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
        page,
        size,
      }),
      this.repo.getSummaryByStatus(),
    ]);

    return { ...result, page, size, summary };
  }
}
