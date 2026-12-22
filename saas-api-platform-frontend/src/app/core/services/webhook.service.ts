import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse, WebhookDeliveryLog, WebhookEndpoint, WebhookWithSecret } from '../models';
import { environment } from '../../../environments/environment';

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

  rotateSecret(id: string): Observable<ApiResponse<WebhookWithSecret>> {
    return this.http.post<ApiResponse<WebhookWithSecret>>(`${this.apiUrl}/${id}/rotate-secret`, {});
  }

  deleteEndpoint(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  testEndpoint(id: string): Observable<ApiResponse<WebhookDeliveryLog>> {
    return this.http.post<ApiResponse<WebhookDeliveryLog>>(`${this.apiUrl}/${id}/test`, {});
  }

  getDeliveryLogs(id: string): Observable<ApiResponse<WebhookDeliveryLog[]>> {
    return this.http.get<ApiResponse<WebhookDeliveryLog[]>>(`${this.apiUrl}/${id}/logs`);
  }
}
