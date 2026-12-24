import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AdminOrganization, ApiResponse, PageResponse } from '../models';

/** Every organization of the platform, for its administrators. */
@Injectable({ providedIn: 'root' })
export class OrganizationAdminService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiBaseUrl}/admin/organizations`;

  list(
    page: number,
    size: number,
    search: string,
    onlySuspended: boolean,
  ): Observable<ApiResponse<PageResponse<AdminOrganization>>> {
    return this.http.get<ApiResponse<PageResponse<AdminOrganization>>>(this.apiUrl, {
      params: {
        page,
        size,
        ...(search ? { search } : {}),
        ...(onlySuspended ? { suspended: true } : {}),
      },
    });
  }

  suspend(id: string, reason: string): Observable<ApiResponse<null>> {
    return this.http.patch<ApiResponse<null>>(`${this.apiUrl}/${id}/status`, {
      suspended: true,
      reason,
    });
  }

  resume(id: string): Observable<ApiResponse<null>> {
    return this.http.patch<ApiResponse<null>>(`${this.apiUrl}/${id}/status`, { suspended: false });
  }
}
