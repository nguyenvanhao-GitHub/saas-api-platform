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
import { ok, toPageResponse } from '../../../../shared/http/api-response';
import { ApiOkEnvelope } from '../../../../shared/http/openapi';
import { I18nService } from '../../../../shared/i18n/i18n.service';
import {
  AddTicketCommentUseCase,
  CreateSupportTicketUseCase,
  isSupportStaff,
  ListSupportTicketsUseCase,
  TransitionTicketStatusUseCase,
} from '../../application/use-cases/support-ticket.use-cases';
import {
  AddTicketCommentRequest,
  CreateSupportTicketRequest,
  ListSupportTicketsQuery,
  TransitionTicketStatusRequest,
} from './dto/support-ticket.request';
import {
  SupportTicketPageResponse,
  SupportTicketResponse,
  TicketCommentResponse,
} from './dto/support-ticket.responses';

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
  @ApiOkEnvelope(SupportTicketResponse, { status: 201 })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateSupportTicketRequest) {
    const ticket = await this.createTicket.execute(user, dto);
    return ok(
      SupportTicketResponse.of(ticket, isSupportStaff(user)),
      this.i18n.t('ticket.created'),
    );
  }

  @Get()
  @RequirePermission('ticket:read')
  @ApiOperation({
    summary: 'List tickets with a summary by status',
    description:
      'Members see the tickets they opened in the current organization, its owner and ' +
      'administrators all of its tickets, support staff every ticket with internal notes.',
  })
  @ApiOkEnvelope(SupportTicketPageResponse)
  async list(@CurrentUser() user: AuthUser, @Query() query: ListSupportTicketsQuery) {
    const { items, total, summary } = await this.listTickets.execute(user, query);
    const content = items.map((item) => SupportTicketResponse.of(item, isSupportStaff(user)));
    return ok({ ...toPageResponse(content, total, query.page, query.size), summary });
  }

  @Patch(':id/transition')
  @RequirePermission('ticket:transition')
  @ApiOperation({ summary: 'Move a ticket through the workflow or hand it over (staff only)' })
  @ApiOkEnvelope(SupportTicketResponse)
  async transition(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionTicketStatusRequest,
  ) {
    const updated = await this.transitionTicket.execute(user, {
      ticketId: id,
      nextStatus: dto.status,
      assigneeEmail: dto.assigneeEmail,
    });
    return ok(SupportTicketResponse.of(updated, true), this.i18n.t('ticket.transitioned'));
  }

  @Post(':id/comments')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('ticket:comment')
  @ApiOperation({
    summary: 'Comment on a ticket; internal notes are staff only',
    description: 'A reply of the customer takes a waiting, resolved or closed ticket up again.',
  })
  @ApiOkEnvelope(TicketCommentResponse, { status: 201 })
  async comment(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddTicketCommentRequest,
  ) {
    const comment = await this.addComment.execute(user, { ticketId: id, ...dto });
    return ok(TicketCommentResponse.of(comment, isSupportStaff(user)));
  }
}
