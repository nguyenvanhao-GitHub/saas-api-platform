import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, of, shareReplay, tap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResponse, AuthSession, OrganizationSummary } from '../models';

/**
 * Session state for the SPA.
 *
 * - The access token lives in memory only (a signal), never in localStorage,
 *   so an XSS payload cannot read a long-lived credential from storage.
 * - The refresh token is an httpOnly cookie set by the API; JavaScript never
 *   sees it. On page load `restoreSession()` exchanges it for a new access
 *   token, which is how a reload keeps the user logged in.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiBaseUrl}/auth`;
  private refreshInFlight$: Observable<string | null> | null = null;

  private readonly session = signal<AuthSession | null>(null);

  readonly currentUser = this.session.asReadonly();
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly isAdmin = computed(() => this.session()?.role === 'ADMIN');
  readonly organization = computed(() => this.session()?.organization ?? null);
  readonly permissions = computed(() => new Set(this.session()?.permissions ?? []));

  getToken(): string | null {
    return this.session()?.accessToken ?? null;
  }

  can(permission: string): boolean {
    return this.permissions().has(permission);
  }

  login(credentials: {
    email: string;
    password: string;
    otp?: string;
  }): Observable<ApiResponse<AuthSession>> {
    return this.http
      .post<ApiResponse<AuthSession>>(`${this.apiUrl}/login`, credentials, {
        withCredentials: true,
      })
      .pipe(tap((res) => this.session.set(res.data)));
  }

  register(data: {
    email: string;
    password: string;
    fullName: string;
  }): Observable<ApiResponse<AuthSession>> {
    return this.http
      .post<ApiResponse<AuthSession>>(`${this.apiUrl}/register`, data, { withCredentials: true })
      .pipe(tap((res) => this.session.set(res.data)));
  }

  submitEmailAction(
    action: 'request-verification' | 'verify-email' | 'accept-invitation',
    token?: string,
  ): Observable<void> {
    const userId = this.session()?.userId;
    const body = action === 'request-verification' ? {} : { token };
    return this.http.post<void>(this.apiUrl + '/' + action, body).pipe(
      tap(() => {
        if (action === 'request-verification') return;
        this.session.update((current) =>
          current && current.userId === userId
            ? { ...current, verificationRequired: false }
            : current,
        );
      }),
    );
  }

  /** Called once at startup (APP_INITIALIZER). Resolves even when there is no session. */
  restoreSession(): Observable<void> {
    return this.refreshAccessToken().pipe(
      map(() => undefined),
      // API unreachable at startup: start signed out rather than block the app.
      catchError(() => of(undefined)),
    );
  }

  /**
   * Exchanges the refresh cookie for a new access token. Concurrent callers
   * share one request: when five API calls hit 401 at the same time, the
   * token is refreshed once and all five are retried with it.
   */
  refreshAccessToken(): Observable<string | null> {
    if (!this.refreshInFlight$) {
      this.refreshInFlight$ = this.http
        // 200 with a new session, or 204 (empty body) when nobody is signed in.
        .post<ApiResponse<AuthSession> | null>(
          `${this.apiUrl}/refresh-token`,
          {},
          { withCredentials: true },
        )
        .pipe(
          tap((res) => this.session.set(res?.data ?? null)),
          map((res) => res?.data.accessToken ?? null),
          catchError((error: unknown) => {
            // Only the API saying the session is gone ends it. A network error or
            // a 5xx keeps the user signed in; the caller sees the error instead.
            if (
              error instanceof HttpErrorResponse &&
              (error.status === 401 || error.status === 403)
            ) {
              this.session.set(null);
              return of(null);
            }
            return throwError(() => error);
          }),
          finalize(() => (this.refreshInFlight$ = null)),
          shareReplay(1),
        );
    }
    return this.refreshInFlight$;
  }

  listOrganizations(): Observable<OrganizationSummary[]> {
    return this.http
      .get<ApiResponse<OrganizationSummary[]>>(`${environment.apiBaseUrl}/organizations`)
      .pipe(map((res) => res.data));
  }

  switchOrganization(organizationId: string): Observable<AuthSession> {
    return this.http
      .post<ApiResponse<AuthSession>>(
        `${this.apiUrl}/switch-organization`,
        { organizationId },
        { withCredentials: true },
      )
      .pipe(
        map((res) => res.data),
        tap((session) => this.session.set(session)),
      );
  }

  logout(): void {
    const token = this.getToken();
    this.http
      .post(
        `${this.apiUrl}/logout`,
        {},
        { withCredentials: true, headers: token ? { Authorization: `Bearer ${token}` } : {} },
      )
      .subscribe({ error: () => undefined });
    this.session.set(null);
  }

  /** Local sign-out without calling the API (used when the session is already gone). */
  clearSession(): void {
    this.session.set(null);
  }
}
