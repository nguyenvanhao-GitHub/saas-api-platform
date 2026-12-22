import { AccessIconComponent } from '../access-icon.component';
import { Component, inject, signal } from '@angular/core';

import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { environment } from '../../../../environments/environment';
import { DemoAccount } from '../../../../environments/demo-account';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [AccessIconComponent, ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  public i18n = inject(TranslationService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly needsOtp = signal(false);
  readonly visible = signal(false);
  public isLoading = signal(false);
  public errorMessage = signal<string | null>(null);

  public readonly demoAccounts: DemoAccount[] = environment.demoAccounts;

  public loginForm = this.fb.group({
    otp: [''],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.maxLength(72)]],
  });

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
          const back = this.route.snapshot.queryParamMap.get('returnUrl');
          // Always a page of this console: the router cannot open another site.
          void this.router.navigateByUrl(back?.startsWith('/') ? back : home);
        },
        error: (err) => {
          this.isLoading.set(false);
          if (['MFA_REQUIRED', 'MFA_INVALID'].includes(err.error?.code)) {
            this.needsOtp.set(true);
            this.loginForm.controls.otp.reset('');
            this.errorMessage.set(err.error.code === 'MFA_INVALID' ? err.error.detail : null);
            return;
          }
          this.errorMessage.set(err.error?.detail || this.i18n.t('auth.login_failed'));
          this.toastService.error(this.i18n.t('auth.login_failed'));
        },
      });
  }
}
