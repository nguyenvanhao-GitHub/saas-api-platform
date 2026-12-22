import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** The login page, which brings the user back to `from` after signing in. */
export function loginUrl(router: Router, from: string): UrlTree {
  const nothingToReturnTo = /^\/(login|dashboard|switching-organization)?(\?|$)/.test(from);
  return router.createUrlTree(['/login'], {
    queryParams: nothingToReturnTo ? {} : { returnUrl: from },
  });
}

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? true : loginUrl(inject(Router), state.url);
};

export const adminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAdmin() ? true : inject(Router).createUrlTree(['/dashboard']);
};

/**
 * Route-level check against the permission matrix of the active organization:
 * `canActivate: [permissionGuard('apikey:read')]`. The API enforces the same
 * permission; this only avoids showing a page the user cannot use.
 */
export const permissionGuard =
  (permission: string): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    return auth.can(permission) ? true : inject(Router).createUrlTree(['/dashboard']);
  };

/** Login/register: a user who already has a session goes straight to the console. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? inject(Router).createUrlTree(['/dashboard']) : true;
};
