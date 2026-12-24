import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { io } from 'socket.io-client';
import { AuthService } from './auth.service';
import { NotificationService } from './notification.service';
import { RealtimeSocketService } from './realtime-socket.service';

jest.mock('socket.io-client', () => ({ io: jest.fn() }));

describe('RealtimeSocketService', () => {
  const handlers: Record<string, (value?: unknown) => void> = {};
  const socket = {
    on: (event: string, handler: (value?: unknown) => void) => (handlers[event] = handler),
    connect: jest.fn(),
    disconnect: jest.fn(),
  };
  const fetchUnreadCount = jest.fn();
  const organization = signal({ id: 'o-1' });
  let realtime: RealtimeSocketService;
  let heard: number;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    (io as jest.Mock).mockReturnValue(socket);
    fetchUnreadCount.mockReturnValue(of({}));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { getToken: () => 'token', organization },
        },
        { provide: NotificationService, useValue: { fetchUnreadCount } },
      ],
    });
    realtime = TestBed.inject(RealtimeSocketService);
    heard = 0;
    realtime.notification$.subscribe(() => heard++);
    realtime.connect();
    handlers['connect']();
    handlers['auth:ready']();
  });
  afterEach(() => {
    realtime.disconnect();
    jest.useRealTimers();
  });

  it('comes back after the server closed it, and asks the pages to look again', () => {
    expect([realtime.connected(), heard]).toEqual([true, 0]);
    // The access token ran out: Socket.IO never reconnects by itself from this.
    handlers['disconnect']('io server disconnect');
    expect(realtime.connected()).toBe(false);
    jest.advanceTimersByTime(2_000);
    expect(fetchUnreadCount).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(1);
    handlers['connect']();
    handlers['auth:ready']();
    // What arrived in between was missed, so listeners load again.
    expect([realtime.connected(), heard]).toEqual([true, 1]);
  });

  it('opens one connection, and a new one for a new session', () => {
    TestBed.tick();
    expect(io).toHaveBeenCalledTimes(1);
    // Same organization, new tokens: the server closed the old socket with the old token.
    organization.set({ id: 'o-1' });
    TestBed.tick();
    expect(io).toHaveBeenCalledTimes(2);
  });

  it('tries less often while the API is away', () => {
    fetchUnreadCount.mockReturnValue(throwError(() => new Error('offline')));
    handlers['disconnect']('io server disconnect');
    jest.advanceTimersByTime(60_000);
    // After 2, 4, 8, 16 seconds; the next one follows after 32.
    expect(fetchUnreadCount).toHaveBeenCalledTimes(4);
    expect(socket.connect).not.toHaveBeenCalled();
  });

  it('leaves a lost network to Socket.IO, and stays closed after logout', () => {
    handlers['disconnect']('transport close');
    jest.advanceTimersByTime(60_000);
    expect(fetchUnreadCount).not.toHaveBeenCalled();

    handlers['disconnect']('io server disconnect');
    realtime.disconnect();
    jest.advanceTimersByTime(60_000);
    expect(fetchUnreadCount).not.toHaveBeenCalled();
  });
});
