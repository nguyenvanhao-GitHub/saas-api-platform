import { Logger } from '@nestjs/common';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

export interface LiveGatewayLog {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  method: string;
  path: string;
  status: number;
  latencyMs: number;
  ip: string;
}

@WebSocketGateway({
  cors: { origin: '*' },
  namespace: '/gateway',
})
export class GatewayEventsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(GatewayEventsGateway.name);

  handleConnection(client: Socket) {
    this.logger.log(`Realtime gateway client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Realtime gateway client disconnected: ${client.id}`);
  }

  emitGatewayLog(log: LiveGatewayLog) {
    this.server?.emit('gateway:log', log);
  }

  emitNotification(userId: string, payload: unknown) {
    this.server?.emit('notification:new', { userId, payload });
  }
}
