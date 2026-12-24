import { Schemas } from '../api';

export type SupportTicket = Schemas['SupportTicketResponse'];
export type TicketComment = Schemas['TicketCommentResponse'];
export type TicketStatus = SupportTicket['status'];
export type TicketPriority = SupportTicket['priority'];
/** One page, and how many tickets there are in each status. */
export type SupportTicketPage = Schemas['SupportTicketPageResponse'];
export type CreateTicketDto = Schemas['CreateSupportTicketRequest'];
