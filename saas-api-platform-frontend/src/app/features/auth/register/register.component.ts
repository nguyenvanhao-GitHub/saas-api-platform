import { AccessIconComponent } from '../access-icon.component';
import { OAuthButtonsComponent } from '../oauth-buttons.component';
import { Component, inject, signal } from '@angular/core';

import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { returnUrl, takeReturnUrl } from '../../../core/guards/auth.guard';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [AccessIconComponent, OAuthButtonsComponent, ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
})
export class RegisterComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  public i18n = inject(TranslationService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly visible = signal(false);
  public isLoading = signal(false);
  public errorMessage = signal<string | null>(null);

  public registerForm = this.fb.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/)]],
  });

  onSubmit(): void {
    if (this.isLoading()) return;
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      this.errorMessage.set(this.i18n.t('access.invalid'));
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { fullName, email, password } = this.registerForm.value;
    this.authService
      .register({ fullName: fullName!, email: email!, password: password! })
      .subscribe({
        next: () => {
          this.isLoading.set(false);
          this.toastService.success(this.i18n.t('auth.register_ok'));
          void this.router.navigateByUrl(
            returnUrl(this.route.snapshot) ?? takeReturnUrl() ?? '/dashboard',
          );
        },
        error: (error: unknown) => {
          this.isLoading.set(false);
          this.errorMessage.set(
            this.toastService.reason(error, this.i18n.t('auth.register_failed')),
          );
        },
      });
  }
}
