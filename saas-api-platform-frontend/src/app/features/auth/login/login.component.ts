import { AccessIconComponent } from '../access-icon.component';
import { OAuthButtonsComponent } from '../oauth-buttons.component';
import { Component, effect, ElementRef, inject, signal, viewChild } from '@angular/core';

import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { returnUrl, takeReturnUrl } from '../../../core/guards/auth.guard';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { problemCode } from '../../../core/utils/problem';
import { environment } from '../../../../environments/environment';
import { DemoAccount } from '../../../../environments/demo-account';

/** Why a sign-in with GitHub or Google brought the visitor back here (`?oauth=`). */
const OAUTH_FAILURES = ['cancelled', 'failed', 'email', 'unverified', 'locked', 'admin'];

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [AccessIconComponent, OAuthButtonsComponent, ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  public i18n = inject(TranslationService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  /** Why a user who was signed in is back here. */
  readonly ended = this.authService.sessionEnded;
  readonly needsOtp = signal(false);
  private readonly otpField = viewChild<ElementRef<HTMLInputElement>>('otpField');
  readonly visible = signal(false);
  public isLoading = signal(false);
  public errorMessage = signal<string | null>(null);

  public readonly demoAccounts: DemoAccount[] = environment.demoAccounts;

  public loginForm = this.fb.group({
    otp: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.maxLength(72)]],
  });

  constructor() {
    const failure = this.route.snapshot.queryParamMap.get('oauth');
    if (failure && OAUTH_FAILURES.includes(failure))
      this.errorMessage.set(this.i18n.t('auth.oauth_' + failure));
    // The code is typed next, so the field that asks for it takes the focus.
    effect(() => this.otpField()?.nativeElement.focus());
  }

  fillDemo(account: DemoAccount): void {
    this.needsOtp.set(false);
    this.loginForm.patchValue({ otp: '', email: account.email, password: account.password });
  }

  onSubmit(): void {
    if (this.isLoading()) return;
    if (
      this.loginForm.invalid ||
      (this.needsOtp() && !/^\d{6}$/.test(this.loginForm.value.otp ?? ''))
    ) {
      this.loginForm.markAllAsTouched();
      this.errorMessage.set(this.i18n.t('access.invalid'));
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { email, password } = this.loginForm.value;
    this.authService
      .login({
        email: email!,
        password: password!,
        ...(this.needsOtp() ? { otp: this.loginForm.value.otp! } : {}),
      })
      .subscribe({
        next: (res) => {
          this.isLoading.set(false);
          this.toastService.success(this.i18n.t('auth.login_ok'));
          const home = res.data.role === 'ADMIN' ? '/admin/dashboard' : '/dashboard';
          // Always a page of this console: the router cannot open another site.
          void this.router.navigateByUrl(returnUrl(this.route.snapshot) ?? takeReturnUrl() ?? home);
        },
        error: (error: unknown) => {
          this.isLoading.set(false);
          const code = problemCode(error);
          if (code === 'MFA_REQUIRED' || code === 'MFA_INVALID') {
            this.needsOtp.set(true);
            this.loginForm.controls.otp.reset('');
          }
          this.errorMessage.set(
            code === 'MFA_REQUIRED'
              ? null
              : this.toastService.reason(error, this.i18n.t('auth.login_failed')),
          );
        },
      });
  }
}
