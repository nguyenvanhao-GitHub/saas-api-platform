import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

export interface TicketItem {
  _id: string;
  code: string;
  title: string;
  description: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  category: string;
  createdBy: string;
  assignee?: string | null;
  createdAt?: string;
}

@Injectable({ providedIn: 'root' })
export class TicketsService {
  constructor(
    private readonly http: HttpClient,
    private readonly auth: AuthService,
  ) {}

  private headers() {
    return new HttpHeaders({
      Authorization: `Bearer ${this.auth.token ?? ''}`,
    });
  }

  list(status?: string) {
    let params = new HttpParams();
    if (status && status !== 'ALL') {
      params = params.set('status', status);
    }
    return this.http.get<{ items: TicketItem[]; cached: boolean }>(
      `${environment.apiUrl}/tickets`,
      { headers: this.headers(), params },
    );
  }

  stats() {
    return this.http.get<{ summary: Record<string, number>; cached: boolean }>(
      `${environment.apiUrl}/tickets/stats`,
      { headers: this.headers() },
    );
  }

  create(payload: {
    title: string;
    description: string;
    priority: string;
    category: string;
  }) {
    return this.http.post<TicketItem>(`${environment.apiUrl}/tickets`, payload, {
      headers: this.headers(),
    });
  }

  updateStatus(id: string, status: string) {
    return this.http.patch<TicketItem>(
      `${environment.apiUrl}/tickets/${id}/status`,
      { status },
      { headers: this.headers() },
    );
  }

  remove(id: string) {
    return this.http.delete(`${environment.apiUrl}/tickets/${id}`, {
      headers: this.headers(),
    });
  }
}
