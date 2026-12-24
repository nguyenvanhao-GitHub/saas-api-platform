import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse, AuditLog, PageResponse } from '../models';
import { environment } from '../../../environments/environment';

/** `org`: what happened in the active organization; `platform`: everywhere, for administrators. */
export type AuditScope = 'org' | 'platform';

@Injectable({
  providedIn: 'root',
})
export class AuditService {
  private http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiBaseUrl}/audit-logs`;

  getLogs(
    scope: AuditScope,
    page: number,
    size: number,
    action = '',
    search = '',
  ): Observable<ApiResponse<PageResponse<AuditLog>>> {
    const url = scope === 'org' ? `${this.apiUrl}/organization` : this.apiUrl;
    return this.http.get<ApiResponse<PageResponse<AuditLog>>>(url, {
      params: { page, size, ...(action ? { action } : {}), ...(search ? { search } : {}) },
    });
  }
}
