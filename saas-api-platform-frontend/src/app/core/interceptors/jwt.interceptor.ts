import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

/** Auth endpoints and the gateway data plane never get the console's bearer token. */
function isExcluded(url: string): boolean {
  return /\/auth\/(login|register|refresh-token|logout)$/.test(url) || url.includes('/gw/');
}

function withToken(req: HttpRequest<unknown>, token: string | null): HttpRequest<unknown> {
  return token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
}

/**
 * Attaches the access token and, when the API answers 401, refreshes it once
 * through the httpOnly cookie and replays the request. Only if the API refuses
 * the refresh is the user sent back to the login page; a network error during
 * the refresh fails the request but keeps the session.
 */
export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  if (isExcluded(req.url)) return next(req);

  const auth = inject(AuthService);
  const router = inject(Router);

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
            auth.clearSession();
            void router.navigate(['/login']);
            return throwError(() => error);
          }
          return next(withToken(req, token));
        }),
      );
    }),
  );
};
