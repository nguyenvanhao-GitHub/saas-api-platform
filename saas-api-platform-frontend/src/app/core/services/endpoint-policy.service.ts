import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, EndpointPolicy, CreateEndpointPolicyDto } from '../models';

@Injectable({
  providedIn: 'root',
})
export class EndpointPolicyService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}/endpoint-policies`;

  getPolicies(upstreamApiId?: string): Observable<EndpointPolicy[]> {
    const params = upstreamApiId ? new HttpParams().set('upstreamApiId', upstreamApiId) : undefined;
    return this.http
      .get<ApiResponse<EndpointPolicy[]>>(this.apiUrl, { params })
      .pipe(map((res) => res.data));
  }

  createPolicy(dto: CreateEndpointPolicyDto): Observable<EndpointPolicy> {
    return this.http
      .post<ApiResponse<EndpointPolicy>>(this.apiUrl, dto)
      .pipe(map((res) => res.data));
  }

  togglePolicy(id: string): Observable<EndpointPolicy> {
    return this.http
      .patch<ApiResponse<EndpointPolicy>>(`${this.apiUrl}/${id}/toggle`, {})
      .pipe(map((res) => res.data));
  }

  deletePolicy(id: string): Observable<void> {
    return this.http.delete<ApiResponse<null>>(`${this.apiUrl}/${id}`).pipe(map(() => undefined));
  }

  previewMask(payload: string): Observable<{ raw: string; masked: string }> {
    return this.http
      .post<ApiResponse<{ raw: string; masked: string }>>(`${this.apiUrl}/mask-preview`, {
        payload,
      })
      .pipe(map((res) => res.data));
  }
}
