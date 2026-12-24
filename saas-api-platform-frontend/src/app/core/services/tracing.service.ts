import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, RequestTrace, TraceWaterfall } from '../models';

/** How many traces the API gives at a time. */
export const TRACES_AT_A_TIME = 50;

export interface TraceQuery {
  outcome?: 'SUCCESS' | 'ERROR' | '';
  /** Part of the path, or a whole trace id. */
  search?: string;
  /** Only older ones than this moment. */
  before?: string;
}

@Injectable({
  providedIn: 'root',
})
export class TracingService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}/traces`;

  getTraces(query: TraceQuery): Observable<RequestTrace[]> {
    const given = Object.entries(query).filter(([, value]) => value);
    return this.http
      .get<ApiResponse<RequestTrace[]>>(this.apiUrl, { params: Object.fromEntries(given) })
      .pipe(map((res) => res.data));
  }

  getWaterfall(traceId: string): Observable<TraceWaterfall> {
    return this.http
      .get<ApiResponse<TraceWaterfall>>(`${this.apiUrl}/${encodeURIComponent(traceId)}/waterfall`)
      .pipe(map((res) => res.data));
  }
}
