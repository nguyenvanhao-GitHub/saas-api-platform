import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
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

  list(status?: string): Observable<ApiResponse<SupportTicketListResponse>> {
    const query = status && status !== 'ALL' ? `?status=${status}` : '';
    return this.http.get<ApiResponse<SupportTicketListResponse>>(
      `${this.apiUrl}${query}`,
    );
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
    return this.http.patch<ApiResponse<SupportTicket>>(
      `${this.apiUrl}/${id}/transition`,
      { status, assigneeEmail },
    );
  }

  addComment(
    id: string,
    body: string,
  ): Observable<ApiResponse<SupportTicketComment>> {
    return this.http.post<ApiResponse<SupportTicketComment>>(
      `${this.apiUrl}/${id}/comments`,
      { body },
    );
  }
}
