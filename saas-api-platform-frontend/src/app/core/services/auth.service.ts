import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import {
  catchError,
  finalize,
  map,
  Observable,
  of,
  shareReplay,
  Subject,
  switchMap,
  tap,
  throwError,
} from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiResponse,
  AuthSession,
  MyOrganization,
  OAuthProvider,
  OrganizationSummary,
} from '../models';

/** Who acts, and in which organization. Data and forms on screen belong to one such pair. */
const identityOf = (session: AuthSession | null): string | null =>
  session && `${session.userId}/${session.organization.id}`;

/**
 * Session state for the SPA.
 *
 * - The access token lives in memory only (a signal), never in localStorage,
 *   so an XSS payload cannot read a long-lived credential from storage.
 * - The refresh token is an httpOnly cookie set by the API; JavaScript never
 *   sees it. On page load `restoreSession()` exchanges it for a new access
 *   token, which is how a reload keeps the user logged in.
 * - All tabs share that cookie. Another tab may switch the organization or sign
 *   in as somebody else; this one learns of it at its next refresh (`moved$`).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiBaseUrl}/auth`;
  private refreshInFlight$: Observable<string | null> | null = null;

  private readonly session = signal<AuthSession | null>(null);
  private readonly refused = signal(false);
  private readonly moved = new Subject<AuthSession>();

  readonly currentUser = this.session.asReadonly();
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly isAdmin = computed(() => this.session()?.role === 'ADMIN');
  readonly organization = computed(() => this.session()?.organization ?? null);
  readonly permissions = computed(() => new Set(this.session()?.permissions ?? []));
  readonly identity = computed(() => identityOf(this.session()));

  /** The API ended a session that was open here; the login page says why it is back. */
  readonly sessionEnded = this.refused.asReadonly();
  /** A refresh brought another person or organization than the page on screen is about. */
  readonly moved$ = this.moved.asObservable();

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
    return this.openSession('login', credentials);
  }

  register(data: {
    email: string;
    password: string;
    fullName: string;
  }): Observable<ApiResponse<AuthSession>> {
    return this.openSession('register', data);
  }

  /** The other accounts one can sign in with. The browser itself opens `auth/oauth/{provider}`. */
  oauthProviders(): Observable<OAuthProvider[]> {
    return this.http
      .get<ApiResponse<{ providers: OAuthProvider[] }>>(`${this.apiUrl}/oauth`)
      .pipe(map((res) => res.data.providers));
  }

  /** Ends every other session of the user; this one goes on. */
  changePassword(data: {
    currentPassword: string;
    newPassword: string;
  }): Observable<ApiResponse<AuthSession>> {
    return this.openSession('change-password', data);
  }

  switchOrganization(organizationId: string): Observable<AuthSession> {
    return this.openSession('switch-organization', { organizationId }).pipe(map((res) => res.data));
  }

  /** These four answer with a session and set the refresh cookie. */
  private openSession(path: string, body: object): Observable<ApiResponse<AuthSession>> {
    return this.http
      .post<ApiResponse<AuthSession>>(`${this.apiUrl}/${path}`, body, { withCredentials: true })
      .pipe(tap((res) => this.keep(res.data)));
  }

  requestVerification(): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/request-verification`, {});
  }

  verifyEmail(token: string): Observable<void> {
    const userId = this.session()?.userId;
    return this.http
      .post<void>(`${this.apiUrl}/verify-email`, { token })
      .pipe(tap(() => this.change(userId, { verificationRequired: false })));
  }

  /** Joins the organization. The session stays where it is until `switchOrganization`. */
  acceptInvitation(token: string): Observable<OrganizationSummary> {
    const userId = this.session()?.userId;
    return this.http
      .post<ApiResponse<OrganizationSummary>>(`${this.apiUrl}/accept-invitation`, { token })
      .pipe(
        map((res) => res.data),
        // The invitation came by email, so accepting it proves the address.
        tap(() => this.change(userId, { verificationRequired: false })),
      );
  }

  /** The user saved a new name; the session shows it in the sidebar. */
  rename(fullName: string): void {
    this.change(this.session()?.userId, { fullName });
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
          map((res) => res?.data ?? null),
          tap((next) => {
            const before = this.identity();
            if (next) this.keep(next);
            else this.end();
            if (next && before && this.identity() !== before) this.moved.next(next);
          }),
          map((next) => next?.accessToken ?? null),
          catchError((error: unknown) => {
            // Only the API saying the session is gone ends it. A network error or
            // a 5xx keeps the user signed in; the caller sees the error instead.
            if (
              error instanceof HttpErrorResponse &&
              (error.status === 401 || error.status === 403)
            ) {
              this.end();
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

  listOrganizations(): Observable<MyOrganization[]> {
    return this.http
      .get<ApiResponse<MyOrganization[]>>(`${environment.apiBaseUrl}/organizations`)
      .pipe(map((res) => res.data));
  }

  /** Creates an organization and goes on in it. */
  createOrganization(name: string): Observable<AuthSession> {
    return this.http
      .post<ApiResponse<OrganizationSummary>>(`${environment.apiBaseUrl}/organizations`, { name })
      .pipe(switchMap((res) => this.switchOrganization(res.data.id)));
  }

  renameOrganization(name: string): Observable<OrganizationSummary> {
    return this.http
      .patch<ApiResponse<OrganizationSummary>>(`${environment.apiBaseUrl}/organizations/current`, {
        name,
      })
      .pipe(
        map((res) => res.data),
        tap((organization) =>
          this.session.update((current) =>
            current?.organization.id === organization.id ? { ...current, organization } : current,
          ),
        ),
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

  private keep(session: AuthSession): void {
    this.refused.set(false);
    this.session.set(session);
  }

  private end(): void {
    if (this.session()) this.refused.set(true);
    this.session.set(null);
  }

  /** Changes the session of `userId`, unless somebody else is signed in by now. */
  private change(userId: string | undefined, change: Partial<AuthSession>): void {
    this.session.update((current) =>
      current && current.userId === userId ? { ...current, ...change } : current,
    );
  }
}
