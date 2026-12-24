import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, switchMap, tap, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, PublicStatusData } from '../models';

export type GatewayStatus = PublicStatusData['overallStatus'] | 'UNKNOWN' | 'UNREACHABLE';

@Injectable({ providedIn: 'root' })
export class StatusService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiBaseUrl}/public/status`;
  private readonly latest = signal<GatewayStatus>('UNKNOWN');

  /** What the last check of `watch` found. */
  readonly overall = this.latest.asReadonly();

  getPublicStatus(): Observable<ApiResponse<PublicStatusData>> {
    return this.http.get<ApiResponse<PublicStatusData>>(this.apiUrl);
  }

  /** Checks now and every minute, for as long as somebody listens. */
  watch(): Observable<GatewayStatus> {
    return timer(0, 60_000).pipe(
      switchMap(() =>
        this.getPublicStatus().pipe(
          map((res): GatewayStatus => res.data.overallStatus),
          // Caught per request: an error reaching the timer would stop the checks for good.
          catchError(() => of<GatewayStatus>('UNREACHABLE')),
        ),
      ),
      tap((status) => this.latest.set(status)),
    );
  }
}
