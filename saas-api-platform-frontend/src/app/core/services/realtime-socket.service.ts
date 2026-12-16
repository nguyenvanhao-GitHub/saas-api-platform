import { effect, inject, Injectable, OnDestroy, signal, untracked } from '@angular/core';
import { Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

export interface LiveGatewayLogEvent {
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

/**
 * One Socket.IO connection per tab. The server reads the access token from the
 * handshake and puts the socket in the rooms of the active organization, so
 * the connection is re-established whenever the organization changes and is
 * closed on logout.
 */
@Injectable({
  providedIn: 'root',
})
export class RealtimeSocketService implements OnDestroy {
  private readonly auth = inject(AuthService);
  private socket: Socket | null = null;
  public connected = signal<boolean>(false);

  public readonly gatewayLog$ = new Subject<LiveGatewayLogEvent>();
  public readonly notification$ = new Subject<{ userId: string; payload: unknown }>();

  constructor() {
    effect(() => {
      const orgId = this.auth.organization()?.id ?? null;
      untracked(() => {
        if (!orgId) this.disconnect();
        else if (this.socket) this.reconnect();
      });
    });
  }

  connect(): void {
    if (this.socket || !this.auth.getToken()) return;

    const baseOrigin = environment.apiBaseUrl.startsWith('http')
      ? new URL(environment.apiBaseUrl).origin
      : window.location.origin;

    this.socket = io(`${baseOrigin}/gateway`, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      // A function, so every reconnect presents the current (refreshed) token.
      auth: (cb) => cb({ token: this.auth.getToken() }),
    });

    this.socket.on('connect', () => this.connected.set(true));
    this.socket.on('disconnect', () => this.connected.set(false));
    this.socket.on('connect_error', () => this.connected.set(false));
    this.socket.on('gateway:log', (event: LiveGatewayLogEvent) => this.gatewayLog$.next(event));
    this.socket.on('notification:new', (data: { userId: string; payload: unknown }) =>
      this.notification$.next(data),
    );
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.connected.set(false);
  }

  private reconnect(): void {
    this.disconnect();
    this.connect();
  }

  ngOnDestroy(): void {
    this.disconnect();
  }
}
