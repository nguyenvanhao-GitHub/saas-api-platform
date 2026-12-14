import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  PermissionsGuard,
  RequirePermission,
} from '../../../../common/auth/permissions.guard';
import { I18nService } from '../../../../common/i18n/i18n.service';
import {
  AuthUserPayload,
  CurrentUser,
  JwtAuthGuard,
} from '../../../../core/auth/auth-guards';
import { ok, toPageResponse } from '../../../../core/http/api-response';
import {
  SUPPORT_TICKET_REPOSITORY,
  SupportTicketRepositoryPort,
} from '../../application/ports/support-ticket.repository.port';
import {
  CreateSupportTicketUseCase,
  ListSupportTicketsUseCase,
  TransitionTicketStatusUseCase,
} from '../../application/use-cases/support-ticket.use-cases';
import { TicketPriority, TicketStatus } from '../../domain/support-ticket.entity';
import {
  AddTicketCommentRequest,
  CreateSupportTicketRequest,
  TransitionTicketStatusRequest,
} from './dto/support-ticket.request';

@ApiTags('Support Tickets & SLA (Clean Architecture)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('support-tickets')
export class SupportTicketsController {
  constructor(
    private readonly createUseCase: CreateSupportTicketUseCase,
    private readonly transitionUseCase: TransitionTicketStatusUseCase,
    private readonly listUseCase: ListSupportTicketsUseCase,
    @Inject(SUPPORT_TICKET_REPOSITORY)
    private readonly repo: SupportTicketRepositoryPort,
    private readonly i18n: I18nService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('ticket:create')
  @ApiOperation({ summary: 'Create support ticket with auto-computed SLA deadlines' })
  async create(
    @CurrentUser() user: AuthUserPayload,
    @Body() dto: CreateSupportTicketRequest,
  ) {
    const ticket = await this.createUseCase.execute({
      userId: user.userId,
      ...dto,
    });
    return ok(ticket, this.i18n.t('ticket.created'));
  }

  @Get()
  @RequirePermission('ticket:read')
  @ApiOperation({ summary: 'List support tickets (paginated + SLA summary)' })
  async list(
    @CurrentUser() user: AuthUserPayload,
    @Query('status') status?: TicketStatus,
    @Query('priority') priority?: TicketPriority,
    @Query('page') page = '0',
    @Query('size') size = '20',
  ) {
    const result = await this.listUseCase.execute({
      userId: user.role === 'ROLE_ADMIN' ? undefined : user.userId,
      status,
      priority,
      page: Number(page),
      size: Number(size),
    });

    return ok({
      ...toPageResponse(result.items, result.total, result.page, result.size),
      summary: result.summary,
    });
  }

  @Patch(':id/transition')
  @ApiOperation({ summary: 'Transition ticket status with strict workflow & SLA checks' })
  async transition(
    @Param('id') id: string,
    @Body() dto: TransitionTicketStatusRequest,
  ) {
    const updated = await this.transitionUseCase.execute({
      ticketId: id,
      nextStatus: dto.status,
      assigneeEmail: dto.assigneeEmail,
    });
    return ok(updated, this.i18n.t('ticket.transitioned'));
  }

  @Post(':id/comments')
  @RequirePermission('ticket:comment')
  @ApiOperation({ summary: 'Add a public or internal comment to a support ticket' })
  async addComment(
    @CurrentUser() user: AuthUserPayload,
    @Param('id') id: string,
    @Body() dto: AddTicketCommentRequest,
  ) {
    const ticket = await this.repo.findById(id);
    if (!ticket) {
      throw new NotFoundException(this.i18n.t('ticket.not_found'));
    }
    const comment = await this.repo.addComment({
      ticketId: id,
      authorEmail: user.email,
      authorRole: user.role,
      body: dto.body.trim(),
      isInternal: user.role === 'ROLE_ADMIN' ? Boolean(dto.isInternal) : false,
    });
    return ok(comment);
  }
}
