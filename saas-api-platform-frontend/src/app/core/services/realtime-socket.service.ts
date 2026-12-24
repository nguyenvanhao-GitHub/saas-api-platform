import { effect, inject, Injectable, OnDestroy, signal, untracked } from '@angular/core';
import { Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';

const FIRST_RETRY_MS = 2_000;
const LAST_RETRY_MS = 60_000;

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
  /** Slug of the organization that was called. */
  organization?: string;
}

/**
 * One Socket.IO connection per tab. The server reads the access token from the
 * handshake and puts the socket in the rooms of the active organization, so
 * the connection is re-established whenever the organization changes and is
 * closed on logout.
 *
 * The server also closes it when the access token expires. Socket.IO does not
 * come back by itself from that, so `renew` gets a new token first.
 */
@Injectable({
  providedIn: 'root',
})
export class RealtimeSocketService implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationService);
  private socket: Socket | null = null;
  private retryIn = FIRST_RETRY_MS;
  private retry?: ReturnType<typeof setTimeout>;
  /** Events may have passed while there was no connection. */
  private missed = false;
  /** Every new session brings a new object, also when the organization is the same. */
  private openedFor: unknown = null;
  public connected = signal<boolean>(false);

  public readonly gatewayLog$ = new Subject<LiveGatewayLogEvent>();
  /** Something new for this user, or the connection is back and something may be. */
  public readonly notification$ = new Subject<{ userId: string; payload: unknown }>();

  constructor() {
    effect(() => {
      const organization = this.auth.organization();
      untracked(() => {
        if (!organization) this.disconnect();
        else if (this.socket && this.openedFor !== organization) this.reconnect();
      });
    });
  }

  connect(): void {
    if (this.socket || !this.auth.getToken()) return;
    this.openedFor = this.auth.organization();

    const baseOrigin = environment.apiBaseUrl.startsWith('http')
      ? new URL(environment.apiBaseUrl).origin
      : window.location.origin;

    this.socket = io(`${baseOrigin}/gateway`, {
      transports: ['websocket', 'polling'],
      reconnectionDelayMax: 30_000,
      // A function, so every reconnect presents the current (refreshed) token.
      auth: (cb) => cb({ token: this.auth.getToken() }),
    });

    this.socket.on('connect', () => this.connected.set(true));
    this.socket.on('auth:ready', () => {
      this.retryIn = FIRST_RETRY_MS;
      if (this.missed) this.notification$.next({ userId: '', payload: null });
      this.missed = false;
    });
    this.socket.on('disconnect', (reason) => {
      this.connected.set(false);
      this.missed = true;
      if (reason === 'io server disconnect') this.renew();
    });
    this.socket.on('connect_error', () => this.connected.set(false));
    this.socket.on('gateway:log', (event: LiveGatewayLogEvent) => this.gatewayLog$.next(event));
    this.socket.on('notification:new', (data: { userId: string; payload: unknown }) =>
      this.notification$.next(data),
    );
  }

  /**
   * Any API call exchanges an expired token (jwt.interceptor), and a new session
   * opens a new connection (constructor). If the token was still good, the
   * connection is opened again here. A tab in the background waits, so that it
   * does not keep a session alive that nobody is using.
   */
  private renew(): void {
    clearTimeout(this.retry);
    const socket = this.socket;
    this.retry = setTimeout(() => {
      if (!this.socket || !this.auth.getToken()) return;
      if (document.hidden) {
        document.addEventListener('visibilitychange', () => this.renew(), { once: true });
        return;
      }
      this.notifications.fetchUnreadCount().subscribe({
        next: () => {
          if (socket === this.socket) socket?.connect();
        },
        error: () => this.renew(),
      });
    }, this.retryIn);
    this.retryIn = Math.min(this.retryIn * 2, LAST_RETRY_MS);
  }

  disconnect(): void {
    clearTimeout(this.retry);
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
