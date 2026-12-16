import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { UserRole } from '@prisma/client';
import { Server, Socket } from 'socket.io';
import { AccessTokenClaims } from '../auth/jwt.strategy';

export interface LiveGatewayLog {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  method: string;
  path: string;
  status: number;
  latencyMs: number;
  ip: string;
  api?: string;
}

const orgRoom = (orgId: string) => `org:${orgId}`;
const userRoom = (userId: string) => `user:${userId}`;
const PLATFORM_ROOM = 'platform';

/**
 * Socket.IO hub. Clients must present their access token in the handshake
 * (`io(url, { auth: { token } })`); they are then placed in rooms for their
 * user and their active organization, so tenants only ever receive their own
 * traffic. Platform admins also join a room that sees every organization.
 */
@WebSocketGateway({
  namespace: '/gateway',
  cors: {
    origin: (process.env.CORS_ORIGIN ?? 'http://localhost:4200').split(','),
    credentials: true,
  },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server?: Server;

  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly jwt: JwtService;

  constructor(config: ConfigService) {
    this.jwt = new JwtService({ secret: config.getOrThrow<string>('JWT_SECRET') });
  }

  handleConnection(client: Socket) {
    const token = (client.handshake.auth as { token?: string } | undefined)?.token;
    try {
      const claims = this.jwt.verify<AccessTokenClaims>(token ?? '');
      if (claims.type !== 'ACCESS') throw new Error('not an access token');
      void client.join([userRoom(claims.sub), orgRoom(claims.orgId)]);
      if (claims.role === UserRole.ADMIN) void client.join(PLATFORM_ROOM);
    } catch {
      client.emit('error', { message: 'Unauthorized' });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Realtime client disconnected: ${client.id}`);
  }

  emitGatewayLog(organizationId: string, log: LiveGatewayLog) {
    this.server?.to([orgRoom(organizationId), PLATFORM_ROOM]).emit('gateway:log', log);
  }

  emitNotification(userId: string, payload: unknown) {
    this.server?.to(userRoom(userId)).emit('notification:new', { userId, payload });
  }
}
