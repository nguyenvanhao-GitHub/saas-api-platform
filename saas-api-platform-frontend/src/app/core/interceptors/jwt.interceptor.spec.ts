import {
  HttpClient,
  HttpErrorResponse,
  provideHttpClient,
  withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { defaultIfEmpty, firstValueFrom, of, tap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { jwtInterceptor } from './jwt.interceptor';

describe('jwtInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let token: string | null;
  let identity: string;
  const auth = {
    getToken: jest.fn(() => token),
    identity: () => identity,
    refreshAccessToken: jest.fn(),
  };
  const router = {
    url: '/invoices',
    navigateByUrl: jest.fn(),
    createUrlTree: jest.fn((path: string[], { queryParams }) => ({ path, ...queryParams })),
  };

  beforeEach(() => {
    token = 'access-1';
    identity = 'u-1/org-1';
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([jwtInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: router },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });
  afterEach(() => backend.verify());

  it('sends the access token as a bearer header', () => {
    http.get('/api/v1/api-keys').subscribe();
    const req = backend.expectOne('/api/v1/api-keys');
    expect(req.request.headers.get('Authorization')).toBe('Bearer access-1');
    req.flush([]);
  });

  it.each([
    '/api/v1/auth/login',
    '/api/v1/auth/refresh-token',
    'http://localhost:3000/gw/acme/fx/rates',
  ])('never sends the console token to %s', (url) => {
    http.get(url).subscribe();
    const req = backend.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('refreshes once on 401 and replays the request with the new token', async () => {
    auth.refreshAccessToken.mockReturnValue(of('access-2'));
    const result = firstValueFrom(http.get<{ ok: boolean }>('/api/v1/api-keys'));

    backend.expectOne('/api/v1/api-keys').flush({}, { status: 401, statusText: 'Unauthorized' });
    const retry = backend.expectOne('/api/v1/api-keys');
    expect(retry.request.headers.get('Authorization')).toBe('Bearer access-2');
    retry.flush({ ok: true });

    await expect(result).resolves.toEqual({ ok: true });
    expect(auth.refreshAccessToken).toHaveBeenCalledTimes(1);
  });

  it('never repeats a change in the organization another tab moved to', async () => {
    auth.refreshAccessToken.mockReturnValue(
      of('access-2').pipe(tap(() => (identity = 'u-1/org-2'))),
    );
    const result = firstValueFrom(
      http.post('/api/v1/api-keys', { keyName: 'CI' }).pipe(defaultIfEmpty('not sent')),
    );
    backend.expectOne('/api/v1/api-keys').flush({}, { status: 401, statusText: 'Unauthorized' });

    await expect(result).resolves.toBe('not sent');
    backend.expectNone('/api/v1/api-keys');
  });

  it('sends the user to the login page when the refresh fails', async () => {
    auth.refreshAccessToken.mockReturnValue(of(null));
    const result = firstValueFrom(http.get('/api/v1/api-keys'));
    backend.expectOne('/api/v1/api-keys').flush({}, { status: 401, statusText: 'Unauthorized' });

    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(router.navigateByUrl).toHaveBeenCalledWith({ path: ['/login'], returnUrl: '/invoices' });
  });

  it('keeps the session when the refresh itself cannot reach the API', async () => {
    auth.refreshAccessToken.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 0, statusText: 'Unknown Error' })),
    );
    const result = firstValueFrom(http.get('/api/v1/api-keys'));
    backend.expectOne('/api/v1/api-keys').flush({}, { status: 401, statusText: 'Unauthorized' });

    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('passes other errors through without refreshing', async () => {
    const result = firstValueFrom(http.get('/api/v1/api-keys'));
    backend.expectOne('/api/v1/api-keys').flush({}, { status: 403, statusText: 'Forbidden' });
    await expect(result).rejects.toMatchObject({ status: 403 });
    expect(auth.refreshAccessToken).not.toHaveBeenCalled();
  });
});
