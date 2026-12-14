import { Injectable, OnDestroy } from '@angular/core';
import { Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SocketService implements OnDestroy {
  private socket: Socket | null = null;
  readonly ticketCreated$ = new Subject<any>();
  readonly ticketUpdated$ = new Subject<any>();
  readonly ticketDeleted$ = new Subject<{ id: string }>();

  connect() {
    if (this.socket) return;
    this.socket = io(`${environment.socketUrl}/tickets`, {
      transports: ['websocket', 'polling'],
    });

    this.socket.on('ticket:created', (ticket) =>
      this.ticketCreated$.next(ticket),
    );
    this.socket.on('ticket:updated', (ticket) =>
      this.ticketUpdated$.next(ticket),
    );
    this.socket.on('ticket:deleted', (payload) =>
      this.ticketDeleted$.next(payload),
    );
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
  }

  ngOnDestroy() {
    this.disconnect();
  }
}
