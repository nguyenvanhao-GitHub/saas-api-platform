import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiResponse,
  FailedDelivery,
  UpdateWebhookDto,
  WebhookDeliveryLog,
  WebhookEndpoint,
  WebhookWithSecret,
} from '../models';

@Injectable({
  providedIn: 'root',
})
export class WebhookService {
  private http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiBaseUrl}/webhooks`;

  getMyEndpoints(): Observable<ApiResponse<WebhookEndpoint[]>> {
    return this.http.get<ApiResponse<WebhookEndpoint[]>>(`${this.apiUrl}/me`);
  }

  registerEndpoint(data: {
    targetUrl: string;
    events: string;
  }): Observable<ApiResponse<WebhookWithSecret>> {
    return this.http.post<ApiResponse<WebhookWithSecret>>(this.apiUrl, data);
  }

  /** The signing secret stays the same. */
  updateEndpoint(id: string, changes: UpdateWebhookDto): Observable<ApiResponse<unknown>> {
    return this.http.patch<ApiResponse<unknown>>(`${this.apiUrl}/${id}`, changes);
  }

  rotateSecret(id: string): Observable<ApiResponse<WebhookWithSecret>> {
    return this.http.post<ApiResponse<WebhookWithSecret>>(`${this.apiUrl}/${id}/rotate-secret`, {});
  }

  deleteEndpoint(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  testEndpoint(id: string): Observable<ApiResponse<WebhookDeliveryLog>> {
    return this.http.post<ApiResponse<WebhookDeliveryLog>>(`${this.apiUrl}/${id}/test`, {});
  }

  /** The latest 50 attempts. */
  getDeliveryLogs(id: string): Observable<ApiResponse<WebhookDeliveryLog[]>> {
    return this.http.get<ApiResponse<WebhookDeliveryLog[]>>(`${this.apiUrl}/${id}/logs`);
  }

  /** The latest 100 events that every attempt failed to deliver. */
  getFailed(id: string): Observable<ApiResponse<FailedDelivery[]>> {
    return this.http.get<ApiResponse<FailedDelivery[]>>(`${this.apiUrl}/${id}/failed`);
  }

  /** Sends one event that was given up again, or without `eventId` all of them. */
  replay(id: string, eventId?: string): Observable<unknown> {
    return this.http.post(`${this.apiUrl}/${id}/replay${eventId ? `/${eventId}` : ''}`, {});
  }
}
