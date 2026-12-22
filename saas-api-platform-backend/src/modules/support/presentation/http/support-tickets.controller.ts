import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser, RequirePermission } from '../../../../shared/auth/decorators';
import { hasPermissions } from '../../../../shared/auth/permissions';
import { ok, toPageResponse } from '../../../../shared/http/api-response';
import { I18nService } from '../../../../shared/i18n/i18n.service';
import {
  AddTicketCommentUseCase,
  CreateSupportTicketUseCase,
  ListSupportTicketsUseCase,
  TransitionTicketStatusUseCase,
} from '../../application/use-cases/support-ticket.use-cases';
import {
  AddTicketCommentRequest,
  CreateSupportTicketRequest,
  ListSupportTicketsQuery,
  TransitionTicketStatusRequest,
} from './dto/support-ticket.request';

@ApiTags('Support Tickets & SLA')
@ApiBearerAuth()
@Controller('support-tickets')
export class SupportTicketsController {
  constructor(
    private readonly createTicket: CreateSupportTicketUseCase,
    private readonly transitionTicket: TransitionTicketStatusUseCase,
    private readonly listTickets: ListSupportTicketsUseCase,
    private readonly addComment: AddTicketCommentUseCase,
    private readonly i18n: I18nService,
  ) {}

  @Post()
  @RequirePermission('ticket:create')
  @ApiOperation({ summary: 'Open a ticket; SLA deadlines are derived from its priority' })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateSupportTicketRequest) {
    const ticket = await this.createTicket.execute({ userId: user.userId, ...dto });
    return ok(ticket, this.i18n.t('ticket.created'));
  }

  @Get()
  @RequirePermission('ticket:read')
  @ApiOperation({
    summary: 'List tickets with an SLA summary (staff see every ticket and internal notes)',
  })
  async list(@CurrentUser() user: AuthUser, @Query() query: ListSupportTicketsQuery) {
    const isStaff = hasPermissions(user, ['ticket:transition']);
    const result = await this.listTickets.execute({
      userId: isStaff ? undefined : user.userId,
      status: query.status,
      priority: query.priority,
      includeInternalNotes: isStaff,
      page: query.page,
      size: query.size,
    });
    return ok({
      ...toPageResponse(result.items, result.total, result.page, result.size),
      summary: result.summary,
    });
  }

  @Patch(':id/transition')
  @RequirePermission('ticket:transition')
  @ApiOperation({ summary: 'Move a ticket through the workflow (staff only)' })
  async transition(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionTicketStatusRequest,
  ) {
    const updated = await this.transitionTicket.execute({
      ticketId: id,
      nextStatus: dto.status,
      assigneeEmail: dto.assigneeEmail,
    });
    return ok(updated, this.i18n.t('ticket.transitioned'));
  }

  @Post(':id/comments')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('ticket:comment')
  @ApiOperation({ summary: 'Comment on a ticket; internal notes are staff only' })
  async comment(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddTicketCommentRequest,
  ) {
    const comment = await this.addComment.execute({
      ticketId: id,
      author: {
        userId: user.userId,
        email: user.email,
        role: user.role,
        canModerate: hasPermissions(user, ['ticket:transition']),
      },
      body: dto.body,
      isInternal: dto.isInternal,
    });
    return ok(comment);
  }
}
