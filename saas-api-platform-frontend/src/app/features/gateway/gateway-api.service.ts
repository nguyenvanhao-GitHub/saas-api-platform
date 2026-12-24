import { HttpClient, HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiKeyItem,
  ApiResponse,
  CreateApiKeyDto,
  CreatedApiKey,
  UpdateApiKeyDto,
  UpstreamApi,
  UpstreamApiForm,
  UsageSummary,
} from '../../core/models';
import { GatewayCall, GatewayCallResult } from './gateway.models';

/** Gateway headers worth showing in the playground. */
const INTERESTING_HEADERS = [
  'content-type',
  'x-ratelimit-limit',
  'x-ratelimit-remaining',
  'retry-after',
  'x-cache',
  'x-request-id',
  'x-gateway-latency-ms',
];

@Injectable({ providedIn: 'root' })
export class GatewayApiService {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiBaseUrl;

  /** The data plane lives next to /api/v1 on the same origin: https://host/gw/... */
  readonly gatewayOrigin = environment.apiBaseUrl.startsWith('http')
    ? new URL(environment.apiBaseUrl).origin
    : window.location.origin;

  // ---- Upstream APIs ---------------------------------------------------------

  listApis(): Observable<UpstreamApi[]> {
    return this.http
      .get<ApiResponse<UpstreamApi[]>>(`${this.api}/upstream-apis`)
      .pipe(map((r) => r.data));
  }

  createApi(form: UpstreamApiForm): Observable<UpstreamApi> {
    return this.http
      .post<ApiResponse<UpstreamApi>>(`${this.api}/upstream-apis`, form)
      .pipe(map((r) => r.data));
  }

  updateApi(
    id: string,
    changes: Partial<UpstreamApiForm> & { isActive?: boolean },
  ): Observable<UpstreamApi> {
    return this.http
      .patch<ApiResponse<UpstreamApi>>(`${this.api}/upstream-apis/${id}`, changes)
      .pipe(map((r) => r.data));
  }

  deleteApi(id: string): Observable<void> {
    return this.http
      .delete<ApiResponse<null>>(`${this.api}/upstream-apis/${id}`)
      .pipe(map(() => undefined));
  }

  // ---- API keys ----------------------------------------------------------------

  listKeys(): Observable<ApiKeyItem[]> {
    return this.http
      .get<ApiResponse<ApiKeyItem[]>>(`${this.api}/api-keys`)
      .pipe(map((r) => r.data));
  }

  createKey(dto: CreateApiKeyDto): Observable<CreatedApiKey> {
    return this.http
      .post<ApiResponse<CreatedApiKey>>(`${this.api}/api-keys`, dto)
      .pipe(map((r) => r.data));
  }

  updateKey(id: string, changes: UpdateApiKeyDto): Observable<ApiKeyItem> {
    return this.http
      .patch<ApiResponse<ApiKeyItem>>(`${this.api}/api-keys/${id}`, changes)
      .pipe(map((r) => r.data));
  }

  toggleKey(id: string): Observable<ApiKeyItem> {
    return this.http
      .patch<ApiResponse<ApiKeyItem>>(`${this.api}/api-keys/${id}/toggle`, {})
      .pipe(map((r) => r.data));
  }

  revokeKey(id: string): Observable<void> {
    return this.http
      .delete<ApiResponse<null>>(`${this.api}/api-keys/${id}`)
      .pipe(map(() => undefined));
  }

  // ---- Usage ---------------------------------------------------------------------

  usageSummary(): Observable<UsageSummary> {
    return this.http
      .get<ApiResponse<UsageSummary>>(`${this.api}/usage/summary`)
      .pipe(map((r) => r.data));
  }

  // ---- Data plane ------------------------------------------------------------------

  gatewayUrl(orgSlug: string, apiSlug: string, path = '/'): string {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `${this.gatewayOrigin}/gw/${orgSlug}/${apiSlug}${cleanPath === '/' ? '' : cleanPath}`;
  }

  /**
   * Calls the gateway exactly like a customer's backend would: with the API key
   * header and no console session. Errors are returned as results, not thrown,
   * because a 429 or 504 is precisely what the playground wants to show.
   */
  call(request: GatewayCall): Observable<GatewayCallResult> {
    const started = performance.now();
    const query = request.query.trim().replace(/^\?/, '');
    const url = `${this.gatewayUrl(request.orgSlug, request.apiSlug, request.path)}${query ? `?${query}` : ''}`;
    const headers = new HttpHeaders({
      'X-API-KEY': request.apiKey,
      ...(request.body ? { 'Content-Type': 'application/json' } : {}),
    });

    const toResult = (
      status: number,
      responseHeaders: HttpHeaders,
      body: string,
    ): GatewayCallResult => ({
      status,
      durationMs: Math.round(performance.now() - started),
      headers: Object.fromEntries(
        INTERESTING_HEADERS.filter((name) => responseHeaders.has(name)).map((name) => [
          name,
          responseHeaders.get(name) ?? '',
        ]),
      ),
      body,
    });

    return this.http
      .request(request.method, url, {
        body: request.body || null,
        headers,
        observe: 'response',
        responseType: 'text',
      })
      .pipe(
        map((res: HttpResponse<string>) => toResult(res.status, res.headers, res.body ?? '')),
        catchError((error: unknown) =>
          error instanceof HttpErrorResponse
            ? // Without an answer (status 0) there is no body, only a browser event.
              of(
                toResult(
                  error.status,
                  error.headers,
                  typeof error.error === 'string' ? error.error : '',
                ),
              )
            : throwError(() => error),
        ),
      );
  }
}
