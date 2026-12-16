import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, CreateFirewallDto, IpFirewallRule } from '../models';

/**
 * `org` rules apply to the active organization's traffic (firewall:read/write);
 * `platform` rules apply to every tenant and are managed by platform admins.
 */
export type FirewallScope = 'org' | 'platform';

@Injectable({
  providedIn: 'root',
})
export class FirewallService {
  private http = inject(HttpClient);

  private url(scope: FirewallScope): string {
    return `${environment.apiBaseUrl}/${scope === 'platform' ? 'platform/firewall' : 'firewall'}`;
  }

  getAllRules(scope: FirewallScope): Observable<ApiResponse<IpFirewallRule[]>> {
    return this.http.get<ApiResponse<IpFirewallRule[]>>(this.url(scope));
  }

  createRule(
    scope: FirewallScope,
    dto: CreateFirewallDto,
  ): Observable<ApiResponse<IpFirewallRule>> {
    return this.http.post<ApiResponse<IpFirewallRule>>(this.url(scope), dto);
  }

  toggleRule(scope: FirewallScope, id: string): Observable<ApiResponse<IpFirewallRule>> {
    return this.http.patch<ApiResponse<IpFirewallRule>>(`${this.url(scope)}/${id}/toggle`, {});
  }

  deleteRule(scope: FirewallScope, id: string): Observable<ApiResponse<void>> {
    return this.http.delete<ApiResponse<void>>(`${this.url(scope)}/${id}`);
  }
}
