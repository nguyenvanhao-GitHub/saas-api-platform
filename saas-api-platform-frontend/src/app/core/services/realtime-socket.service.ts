import { Injectable, OnDestroy, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../../environments/environment';

export interface LiveGatewayLogEvent {
  id: string;
  timestamp: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  method: string;
  path: string;
  status: number;
  latencyMs: number;
  ip: string;
}

@Injectable({
  providedIn: 'root',
})
export class RealtimeSocketService implements OnDestroy {
  private socket: Socket | null = null;
  public connected = signal<boolean>(false);

  public readonly gatewayLog$ = new Subject<LiveGatewayLogEvent>();
  public readonly notification$ = new Subject<{
    userId: string;
    payload: unknown;
  }>();

  connect(): void {
    if (this.socket) return;

    const baseOrigin = environment.apiBaseUrl.startsWith('http')
      ? new URL(environment.apiBaseUrl).origin
      : window.location.origin;

    this.socket = io(`${baseOrigin}/gateway`, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    this.socket.on('connect', () => this.connected.set(true));
    this.socket.on('disconnect', () => this.connected.set(false));
    this.socket.on('connect_error', () => this.connected.set(false));

    this.socket.on('gateway:log', (event: LiveGatewayLogEvent) => {
      this.gatewayLog$.next(event);
    });

    this.socket.on(
      'notification:new',
      (data: { userId: string; payload: unknown }) => {
        this.notification$.next(data);
      },
    );
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
    this.connected.set(false);
  }

  ngOnDestroy(): void {
    this.disconnect();
  }
}
