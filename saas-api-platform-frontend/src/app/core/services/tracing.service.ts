import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, RequestTrace, TraceWaterfallDto } from '../models';

@Injectable({
  providedIn: 'root',
})
export class TracingService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiBaseUrl}/traces`;

  getRecentTraces(): Observable<RequestTrace[]> {
    return this.http.get<ApiResponse<RequestTrace[]>>(this.apiUrl).pipe(map((res) => res.data));
  }

  getWaterfall(traceId: string): Observable<TraceWaterfallDto> {
    return this.http
      .get<ApiResponse<TraceWaterfallDto>>(`${this.apiUrl}/${traceId}/waterfall`)
      .pipe(map((res) => res.data));
  }
}
