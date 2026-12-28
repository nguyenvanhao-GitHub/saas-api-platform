import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Params, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { keepReturnUrl } from '../../../core/guards/auth.guard';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  /** Signs in and returns the page that opens. */
  function signIn(role: string, query: Params = {}, fragment: string | null = null): string {
    TestBed.resetTestingModule().configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(query), fragment } },
        },
        {
          provide: AuthService,
          useValue: {
            login: () => of({ data: { role } }),
            sessionEnded: () => false,
            oauthProviders: () => of([]),
          },
        },
        { provide: ToastService, useValue: { success: jest.fn() } },
        { provide: TranslationService, useValue: { t: (key: string) => key } },
      ],
    });
    const opened = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const page = TestBed.createComponent(LoginComponent).componentInstance;
    page.loginForm.patchValue({ email: 'dev@acme.test', password: 'Secret123' });
    page.onSubmit();
    return opened.mock.calls[0][0] as string;
  }

  it('goes back to the page the visitor asked for, or to their dashboard', () => {
    expect(signIn('USER', { returnUrl: '/invoices?page=2' })).toBe('/invoices?page=2');
    expect(signIn('USER')).toBe('/dashboard');
    expect(signIn('ADMIN')).toBe('/admin/dashboard');
  });

  it('ignores an address that is not a page of the console', () => {
    expect(signIn('USER', { returnUrl: 'https://evil.test' })).toBe('/dashboard');
    expect(signIn('USER', { plan: '../admin' })).toBe('/dashboard');
  });

  it('opens the invitation from an email, or the plan chosen on the public site', () => {
    expect(signIn('USER', { returnUrl: '/profile' }, 'invite=abc')).toBe('/profile#invite=abc');
    expect(signIn('USER', { plan: 'GROWTH' })).toBe('/marketplace?plan=GROWTH');
  });

  it('opens the page kept while the visitor was at GitHub or Google, once', () => {
    keepReturnUrl('/profile#invite=abc');
    expect(signIn('USER')).toBe('/profile#invite=abc');
    expect(signIn('USER')).toBe('/dashboard');
  });

  it('says why a sign-in with GitHub or Google failed, and ignores codes it does not know', () => {
    const shown = (oauth: string) => {
      signIn('USER', { oauth });
      return TestBed.createComponent(LoginComponent).componentInstance.errorMessage();
    };
    expect(shown('unverified')).toBe('auth.oauth_unverified');
    expect(shown('Call this number')).toBeNull();
  });

  /** A page whose sign-in the API refuses with `problem`. */
  function refused(problem: object, status = 401) {
    TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            login: () => throwError(() => new HttpErrorResponse({ status, error: problem })),
            sessionEnded: () => true,
            oauthProviders: () => of([]),
          },
        },
        { provide: TranslationService, useValue: { t: (key: string) => key } },
      ],
    });
    const fixture = TestBed.createComponent(LoginComponent);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    const alert = () => fixture.nativeElement.querySelector('[role=alert]')?.textContent.trim();
    const before = alert();
    fixture.componentInstance.loginForm.patchValue({
      email: 'dev@acme.test',
      password: 'Secret123',
    });
    fixture.componentInstance.onSubmit();
    fixture.detectChanges();
    return { before, after: alert() };
  }

  it('says why the user is back here, then why the sign-in failed', () => {
    const { before, after } = refused({ detail: 'Try again in 5 minutes' }, 429);
    expect(before).toBe('session.ended');
    expect(after).toBe('Try again in 5 minutes');
  });

  it('puts the cursor into the field for the code once it is asked for', () => {
    refused({ code: 'MFA_REQUIRED', detail: 'Code needed' });
    expect(document.activeElement?.id).toBe('admin-otp');
  });
});
