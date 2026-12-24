import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, AppNotification, PageResponse, UnreadCount } from '../models';

@Injectable({
  providedIn: 'root',
})
export class NotificationService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiBaseUrl}/notifications`;

  readonly unreadCount = signal(0);
  readonly notifications = signal<AppNotification[]>([]);

  /** The newest `size` ones. */
  getMyNotifications(size: number): Observable<ApiResponse<PageResponse<AppNotification>>> {
    return this.http
      .get<ApiResponse<PageResponse<AppNotification>>>(`${this.apiUrl}/me`, {
        params: { page: 0, size },
      })
      .pipe(tap(({ data }) => this.notifications.set(data.content)));
  }

  fetchUnreadCount(): Observable<ApiResponse<UnreadCount>> {
    return this.http
      .get<ApiResponse<UnreadCount>>(`${this.apiUrl}/unread-count`)
      .pipe(tap(({ data }) => this.unreadCount.set(data.unreadCount)));
  }

  markAsRead(id: string): Observable<ApiResponse<AppNotification>> {
    return this.http.patch<ApiResponse<AppNotification>>(`${this.apiUrl}/${id}/read`, {}).pipe(
      tap(() => {
        this.notifications.update((list) =>
          list.map((n) => (n.id === id ? { ...n, isRead: true } : n)),
        );
        this.unreadCount.update((c) => Math.max(0, c - 1));
      }),
    );
  }

  markAllAsRead(): Observable<unknown> {
    return this.http.post(`${this.apiUrl}/read-all`, {}).pipe(
      tap(() => {
        this.notifications.update((list) => list.map((n) => ({ ...n, isRead: true })));
        this.unreadCount.set(0);
      }),
    );
  }
}
