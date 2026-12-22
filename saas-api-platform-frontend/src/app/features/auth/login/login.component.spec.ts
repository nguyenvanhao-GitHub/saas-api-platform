import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  /** Signs in and returns the page that opens. */
  function signIn(role: string, returnUrl?: string): string {
    TestBed.resetTestingModule().configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({ returnUrl }) } },
        },
        { provide: AuthService, useValue: { login: () => of({ data: { role } }) } },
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
    expect(signIn('USER', '/invoices?page=2')).toBe('/invoices?page=2');
    expect(signIn('USER')).toBe('/dashboard');
    expect(signIn('ADMIN')).toBe('/admin/dashboard');
  });

  it('ignores an address that is not a page of the console', () => {
    expect(signIn('USER', 'https://evil.test')).toBe('/dashboard');
  });
});
