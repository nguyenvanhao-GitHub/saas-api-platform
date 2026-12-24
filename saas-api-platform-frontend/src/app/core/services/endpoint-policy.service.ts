import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiResponse,
  CreateEndpointPolicyDto,
  EndpointPolicy,
  EndpointPolicyListItem,
  MaskPreview,
} from '../models';

@Injectable({
  providedIn: 'root',
})
export class EndpointPolicyService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}/endpoint-policies`;

  getPolicies(): Observable<EndpointPolicyListItem[]> {
    return this.http
      .get<ApiResponse<EndpointPolicyListItem[]>>(this.apiUrl)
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

  previewMask(payload: string): Observable<MaskPreview> {
    return this.http
      .post<ApiResponse<MaskPreview>>(`${this.apiUrl}/mask-preview`, { payload })
      .pipe(map((res) => res.data));
  }
}
