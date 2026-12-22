import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PageResponse } from '../models';

export interface SupportTicketComment {
  id: string;
  ticketId: string;
  authorEmail: string;
  authorRole: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  code: string;
  title: string;
  description: string;
  category: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status: 'OPEN' | 'IN_PROGRESS' | 'WAITING_CUSTOMER' | 'RESOLVED' | 'CLOSED';
  assigneeEmail?: string | null;
  slaResponseDueAt: string;
  slaResolutionDueAt: string;
  slaBreached: boolean;
  createdAt: string;
  comments?: SupportTicketComment[];
}

export interface SupportTicketListResponse extends PageResponse<SupportTicket> {
  summary: Record<string, number>;
}

@Injectable({ providedIn: 'root' })
export class SupportTicketService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}/support-tickets`;

  /** `page` is zero-based. */
  list(
    status: string,
    page: number,
    size: number,
  ): Observable<ApiResponse<SupportTicketListResponse>> {
    let params = new HttpParams().set('page', page).set('size', size);
    if (status !== 'ALL') params = params.set('status', status);
    return this.http.get<ApiResponse<SupportTicketListResponse>>(this.apiUrl, { params });
  }

  create(payload: {
    title: string;
    description: string;
    category: string;
    priority: string;
  }): Observable<ApiResponse<SupportTicket>> {
    return this.http.post<ApiResponse<SupportTicket>>(this.apiUrl, payload);
  }

  transition(
    id: string,
    status: string,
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
  ): Observable<ApiResponse<SupportTicketComment>> {
    return this.http.post<ApiResponse<SupportTicketComment>>(`${this.apiUrl}/${id}/comments`, {
      body,
      isInternal,
    });
  }
}
