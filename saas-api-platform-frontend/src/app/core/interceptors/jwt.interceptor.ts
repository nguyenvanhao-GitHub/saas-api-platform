import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, EMPTY, switchMap, throwError } from 'rxjs';
import { loginUrl } from '../guards/auth.guard';
import { AuthService } from '../services/auth.service';

/** Skip automatic token injection and refresh. Logout supplies its own token to revoke. */
function isExcluded(url: string): boolean {
  return (
    /\/auth\/(login|register|forgot-password|reset-password|refresh-token|logout)$/.test(url) ||
    url.includes('/gw/')
  );
}

function withToken(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
}

/**
 * Attaches the access token and, when the API answers 401, refreshes it once
 * through the httpOnly cookie and replays the request. Only if the API refuses
 * the refresh is the user sent back to the login page; a network error during
 * the refresh fails the request but keeps the session.
 *
 * The new token may be for another organization, chosen in another tab. A request
 * is never replayed there: it was meant for the one it was sent from. It ends
 * without an answer, and the layout opens the page again (AuthService.moved$).
 */
export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  if (isExcluded(req.url)) return next(req);

  const auth = inject(AuthService);
  const router = inject(Router);
  const sentAs = auth.identity();

  return next(withToken(req, auth.getToken())).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse) || error.status !== 401) {
        return throwError(() => error);
      }
      return auth.refreshAccessToken().pipe(
        // The refresh could not reach the API: keep the session, fail this request.
        catchError(() => throwError(() => error)),
        switchMap((token) => {
          if (!token) {
            // Several requests may fail together; the first one already left the page.
            if (!router.url.startsWith('/login')) {
              void router.navigateByUrl(loginUrl(router, router.url));
            }
            return throwError(() => error);
          }
          return auth.identity() === sentAs ? next(withToken(req, token)) : EMPTY;
        }),
      );
    }),
  );
};
