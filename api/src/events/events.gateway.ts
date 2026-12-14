import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
  namespace: '/tickets',
})
export class EventsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(EventsGateway.name);

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage('joinRoom')
  handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { room: string },
  ) {
    if (payload?.room) {
      client.join(payload.room);
      return { event: 'joined', room: payload.room };
    }
    return { event: 'error', message: 'Room is required' };
  }

  emitTicketCreated(ticket: unknown) {
    this.server?.emit('ticket:created', ticket);
  }

  emitTicketUpdated(ticket: unknown) {
    this.server?.emit('ticket:updated', ticket);
  }

  emitTicketDeleted(ticketId: string) {
    this.server?.emit('ticket:deleted', { id: ticketId });
  }
}
