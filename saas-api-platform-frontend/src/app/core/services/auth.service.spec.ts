import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

const REFRESH = `${environment.apiBaseUrl}/auth/refresh-token`;

function session(accessToken = 'access-1') {
  return {
    accessToken,
    expiresIn: 900,
    userId: 'u-1',
    email: 'dev@test.local',
    fullName: 'Dev',
    role: 'USER',
    organization: { id: 'org-1', name: 'Acme', slug: 'acme', role: 'OWNER' },
    permissions: ['apikey:read', 'apikey:write'],
  };
}

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('restores the session from the refresh cookie on startup', async () => {
    const restored = firstValueFrom(auth.restoreSession());
    const req = http.expectOne(REFRESH);
    expect(req.request.withCredentials).toBe(true);
    req.flush({ data: session() });
    await restored;

    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.getToken()).toBe('access-1');
    expect(auth.organization()?.slug).toBe('acme');
    expect(auth.can('apikey:write')).toBe(true);
    expect(auth.can('member:manage')).toBe(false);
  });

  it('clears the verification notice only after a successful confirmation', async () => {
    const restored = firstValueFrom(auth.restoreSession());
    http.expectOne(REFRESH).flush({ data: { ...session(), verificationRequired: true } });
    await restored;
    const request = firstValueFrom(auth.submitEmailAction('request-verification'));
    http.expectOne(environment.apiBaseUrl + '/auth/request-verification').flush(null);
    await request;
    expect(auth.currentUser()?.verificationRequired).toBe(true);
    const confirm = firstValueFrom(auth.submitEmailAction('verify-email', 'example'));
    const req = http.expectOne(environment.apiBaseUrl + '/auth/verify-email');
    expect(req.request.body).toEqual({ token: 'example' });
    expect(auth.currentUser()?.verificationRequired).toBe(true);
    req.flush(null, { status: 204, statusText: 'No Content' });
    await confirm;
    expect(auth.currentUser()?.verificationRequired).toBe(false);
    expect(auth.getToken()).toBe('access-1');
  });

  it('sends both credentials for revocation before clearing the local session', async () => {
    const restored = firstValueFrom(auth.restoreSession());
    http.expectOne(REFRESH).flush({ data: session() });
    await restored;
    auth.logout();
    const req = http.expectOne((r) => r.url.endsWith('/auth/logout'));
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.headers.get('Authorization')).toBe('Bearer access-1');
    expect(auth.getToken()).toBeNull();
    req.flush({});
  });

  it('treats 204 (no cookie) as signed out, without an error', async () => {
    const restored = firstValueFrom(auth.restoreSession());
    http.expectOne(REFRESH).flush(null, { status: 204, statusText: 'No Content' });
    await expect(restored).resolves.toBeUndefined();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('shares one refresh request between concurrent callers', async () => {
    const tokens = Promise.all([
      firstValueFrom(auth.refreshAccessToken()),
      firstValueFrom(auth.refreshAccessToken()),
      firstValueFrom(auth.refreshAccessToken()),
    ]);
    http.expectOne(REFRESH).flush({ data: session('access-2') });
    await expect(tokens).resolves.toEqual(['access-2', 'access-2', 'access-2']);
  });

  it('signs out locally when the refresh is refused', async () => {
    const token = firstValueFrom(auth.refreshAccessToken());
    http.expectOne(REFRESH).flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(token).resolves.toBeNull();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('keeps the session when the refresh cannot reach the API', async () => {
    const restored = firstValueFrom(auth.restoreSession());
    http.expectOne(REFRESH).flush({ data: session() });
    await restored;

    const token = firstValueFrom(auth.refreshAccessToken());
    http.expectOne(REFRESH).error(new ProgressEvent('error'), { status: 0 });
    await expect(token).rejects.toMatchObject({ status: 0 });
    expect(auth.isAuthenticated()).toBe(true);
  });

  it('keeps the session on a server error during the refresh', async () => {
    const restored = firstValueFrom(auth.restoreSession());
    http.expectOne(REFRESH).flush({ data: session() });
    await restored;

    const token = firstValueFrom(auth.refreshAccessToken());
    http.expectOne(REFRESH).flush({}, { status: 503, statusText: 'Service Unavailable' });
    await expect(token).rejects.toMatchObject({ status: 503 });
    expect(auth.getToken()).toBe('access-1');
  });

  it('starts signed out, without failing, when the API is down at startup', async () => {
    const restored = firstValueFrom(auth.restoreSession());
    http.expectOne(REFRESH).error(new ProgressEvent('error'), { status: 0 });
    await expect(restored).resolves.toBeUndefined();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('starts a new refresh once the previous one finished', async () => {
    const first = firstValueFrom(auth.refreshAccessToken());
    http.expectOne(REFRESH).flush({ data: session('access-1') });
    await first;
    const second = firstValueFrom(auth.refreshAccessToken());
    http.expectOne(REFRESH).flush({ data: session('access-2') });
    await expect(second).resolves.toBe('access-2');
  });
});
