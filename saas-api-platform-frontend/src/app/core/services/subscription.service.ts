import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { AdminSubscription, ApiResponse, PageResponse, Subscription } from '../models';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class SubscriptionService {
  private http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiBaseUrl}/subscriptions`;

  subscribe(productId: string, couponCode?: string): Observable<ApiResponse<Subscription>> {
    return this.http.post<ApiResponse<Subscription>>(`${this.apiUrl}/${productId}`, {
      couponCode,
    });
  }

  getMySubscriptions(): Observable<ApiResponse<Subscription[]>> {
    return this.http.get<ApiResponse<Subscription[]>>(`${this.apiUrl}/me`);
  }

  cancelSubscription(id: string): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.apiUrl}/${id}/cancel`, {});
  }

  getAllSubscriptions(
    page: number,
    size: number,
    status = '',
    search = '',
  ): Observable<ApiResponse<PageResponse<AdminSubscription>>> {
    return this.http.get<ApiResponse<PageResponse<AdminSubscription>>>(`${this.apiUrl}/admin`, {
      params: { page, size, ...(status ? { status } : {}), ...(search ? { search } : {}) },
    });
  }
}
