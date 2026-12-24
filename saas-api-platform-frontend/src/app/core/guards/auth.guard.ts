import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router, UrlTree } from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * The login page, which brings the user back to `from` after signing in. What follows "#"
 * stays there: it may be a code from an email, and a browser never sends it to a server.
 */
export function loginUrl(router: Router, from: string): UrlTree {
  if (/^\/(login|dashboard|switching-organization)?([?#]|$)/.test(from)) {
    return router.createUrlTree(['/login']);
  }
  const [page, fragment] = from.split('#');
  return router.createUrlTree(['/login'], { queryParams: { returnUrl: page }, fragment });
}

/**
 * The page of this console a visitor asked for before signing in, if there is one. The public
 * site sends whoever chose a plan there to "/register?plan=GROWTH".
 */
export function returnUrl({ queryParamMap, fragment }: ActivatedRouteSnapshot): string | null {
  const page = queryParamMap.get('returnUrl');
  if (page?.startsWith('/')) return fragment ? `${page}#${fragment}` : page;
  const plan = queryParamMap.get('plan');
  return plan && /^\w{1,64}$/.test(plan) ? `/marketplace?plan=${plan}` : null;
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

/** Login/register: a user who already has a session goes straight to the page they asked for. */
export const guestGuard: CanActivateFn = (route) => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? inject(Router).parseUrl(returnUrl(route) ?? '/dashboard') : true;
};
