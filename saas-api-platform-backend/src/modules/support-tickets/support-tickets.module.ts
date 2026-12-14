import { Module } from '@nestjs/common';
import { SUPPORT_TICKET_REPOSITORY } from './application/ports/support-ticket.repository.port';
import {
  CreateSupportTicketUseCase,
  ListSupportTicketsUseCase,
  TransitionTicketStatusUseCase,
} from './application/use-cases/support-ticket.use-cases';
import { PrismaSupportTicketRepository } from './infrastructure/persistence/prisma-support-ticket.repository';
import { SupportTicketsController } from './presentation/http/support-tickets.controller';

@Module({
  controllers: [SupportTicketsController],
  providers: [
    CreateSupportTicketUseCase,
    TransitionTicketStatusUseCase,
    ListSupportTicketsUseCase,
    {
      provide: SUPPORT_TICKET_REPOSITORY,
      useClass: PrismaSupportTicketRepository,
    },
  ],
  exports: [CreateSupportTicketUseCase, TransitionTicketStatusUseCase],
})
export class SupportTicketsModule {}
