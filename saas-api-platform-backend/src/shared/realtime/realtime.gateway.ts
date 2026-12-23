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
import { Namespace, Socket } from 'socket.io';
import { JwtStrategy, AccessTokenClaims } from '../auth/jwt.strategy';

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
  /** Slug of the organization, for administrators who see the traffic of all. */
  organization?: string;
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
  server?: Namespace;

  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly jwt: JwtService;

  constructor(
    config: ConfigService,
    private readonly sessions: JwtStrategy,
  ) {
    this.jwt = new JwtService({ secret: config.getOrThrow<string>('JWT_SECRET') });
  }

  async handleConnection(client: Socket) {
    const token = (client.handshake.auth as { token?: string } | undefined)?.token;
    try {
      const check = async () => {
        const claims = this.jwt.verify<AccessTokenClaims>(token ?? '');
        await this.sessions.authorize(token ?? null, claims);
        return claims;
      };
      const claims = await check();
      if (!client.connected) return;
      const timer = setInterval(() => {
        void check().catch(() => client.disconnect(true));
      }, 4000);
      client.once('disconnect', () => clearInterval(timer));
      await client.join([userRoom(claims.sub), orgRoom(claims.orgId)]);
      if (claims.role === UserRole.ADMIN) await client.join(PLATFORM_ROOM);
      client.emit('auth:ready');
    } catch {
      client.emit('error', { message: 'Unauthorized' });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Realtime client disconnected: ${client.id}`);
  }

  private readonly queues = new WeakMap<Socket, Array<{ event: string; data: unknown }>>();

  // Rooms are routing hints. Authorization is checked again after the events in
  // each batch were queued. Never let a slow client accumulate unlimited work.
  private send(rooms: string[], event: string, data: unknown) {
    const server = this.server;
    if (!server) return;
    const targets = new Set<string>();
    for (const room of rooms) {
      for (const id of server.adapter.rooms.get(room) ?? []) targets.add(id);
    }
    for (const id of targets) {
      const socket = server.sockets.get(id);
      if (!socket?.connected) continue;
      const batch = this.queues.get(socket);
      if (batch) {
        if (batch.length >= 128) socket.disconnect(true);
        else batch.push({ event, data });
        continue;
      }
      const queue = [{ event, data }];
      this.queues.set(socket, queue);
      void this.flush(socket, queue);
    }
  }

  private async flush(socket: Socket, queue: Array<{ event: string; data: unknown }>) {
    try {
      while (queue.length && socket.connected) {
        const events = queue.splice(0);
        const token = socket.handshake.auth?.token;
        const claims = this.jwt.verify<AccessTokenClaims>(token);
        await this.sessions.authorize(token, claims);
        if (socket.connected) for (const item of events) socket.emit(item.event, item.data);
      }
    } catch {
      socket.disconnect(true);
    } finally {
      this.queues.delete(socket);
    }
  }

  emitGatewayLog(organizationId: string, log: LiveGatewayLog) {
    this.send([orgRoom(organizationId), PLATFORM_ROOM], 'gateway:log', log);
  }

  emitNotification(userId: string, payload: unknown) {
    this.send([userRoom(userId)], 'notification:new', { userId, payload });
  }
}
