import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { AuthService } from '../services/auth.service';
import { adminGuard, authGuard, guestGuard, permissionGuard } from './auth.guard';

describe('route guards', () => {
  const state = { authenticated: false, admin: false, permissions: new Set<string>() };
  const auth = {
    isAuthenticated: () => state.authenticated,
    isAdmin: () => state.admin,
    can: (permission: string) => state.permissions.has(permission),
  };

  beforeEach(() => {
    Object.assign(state, { authenticated: false, admin: false, permissions: new Set() });
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
  });

  function run(guard: CanActivateFn, url = '/dashboard'): true | string {
    const result = TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    );
    if (result === true) return true;
    return TestBed.inject(Router).serializeUrl(result as UrlTree);
  }

  it('sends signed-out visitors to /login', () => {
    expect(run(authGuard)).toBe('/login');
    state.authenticated = true;
    expect(run(authGuard)).toBe(true);
  });

  it('remembers the page a signed-out visitor asked for', () => {
    expect(run(authGuard, '/invoices?page=2')).toBe('/login?returnUrl=%2Finvoices%3Fpage%3D2');
    expect(run(authGuard, '/admin/dashboard')).toBe('/login?returnUrl=%2Fadmin%2Fdashboard');
    for (const url of ['/', '/login', '/dashboard', '/switching-organization']) {
      expect(run(authGuard, url)).toBe('/login');
    }
  });

  it('keeps signed-in users away from the login page', () => {
    expect(run(guestGuard)).toBe(true);
    state.authenticated = true;
    expect(run(guestGuard)).toBe('/dashboard');
  });

  it('only lets platform admins into admin pages', () => {
    expect(run(adminGuard)).toBe('/dashboard');
    state.admin = true;
    expect(run(adminGuard)).toBe(true);
  });

  it('checks the permission of the active organization', () => {
    expect(run(permissionGuard('apikey:read'))).toBe('/dashboard');
    state.permissions = new Set(['apikey:read']);
    expect(run(permissionGuard('apikey:read'))).toBe(true);
  });
});
