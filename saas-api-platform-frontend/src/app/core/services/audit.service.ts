import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ApiResponse, AuditLog, PageResponse } from '../models';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class AuditService {
  private http = inject(HttpClient);

  private readonly apiUrl = `${environment.apiBaseUrl}/audit-logs`;

  getAllAuditLogs(
    page: number,
    size: number,
    action = '',
    search = '',
  ): Observable<ApiResponse<PageResponse<AuditLog>>> {
    return this.http.get<ApiResponse<PageResponse<AuditLog>>>(this.apiUrl, {
      params: { page, size, ...(action ? { action } : {}), ...(search ? { search } : {}) },
    });
  }
}
