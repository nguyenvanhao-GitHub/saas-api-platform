import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiResponse,
  CreateTicketDto,
  SupportTicket,
  SupportTicketPage,
  TicketComment,
  TicketStatus,
} from '../models';

@Injectable({ providedIn: 'root' })
export class SupportTicketService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}/support-tickets`;

  /** `page` is zero-based. */
  list(
    status: TicketStatus | 'ALL',
    page: number,
    size: number,
  ): Observable<ApiResponse<SupportTicketPage>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (status !== 'ALL') params = params.set('status', status);
    return this.http.get<ApiResponse<SupportTicketPage>>(this.apiUrl, { params });
  }

  create(payload: CreateTicketDto): Observable<ApiResponse<SupportTicket>> {
    return this.http.post<ApiResponse<SupportTicket>>(this.apiUrl, payload);
  }

  /** Staff only. The same status with another assignee only hands the ticket over. */
  transition(
    id: string,
    status: TicketStatus,
    assigneeEmail?: string,
  ): Observable<ApiResponse<SupportTicket>> {
    return this.http.patch<ApiResponse<SupportTicket>>(`${this.apiUrl}/${id}/transition`, {
      status,
      assigneeEmail,
    });
  }

  /** Only staff may write internal notes; customers never see them. */
  addComment(
    id: string,
    body: string,
    isInternal: boolean,
  ): Observable<ApiResponse<TicketComment>> {
    return this.http.post<ApiResponse<TicketComment>>(`${this.apiUrl}/${id}/comments`, {
      body,
      isInternal,
    });
  }
}
