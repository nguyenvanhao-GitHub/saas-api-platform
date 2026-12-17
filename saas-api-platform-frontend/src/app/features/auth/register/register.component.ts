import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <form [formGroup]="registerForm" (ngSubmit)="onSubmit()" class="space-y-5">
      <div>
        <h3 class="text-xl font-bold text-white mb-1">{{ i18n.t('auth.register_title') }}</h3>
        <p class="text-xs text-slate-400">{{ i18n.t('auth.register_sub') }}</p>
      </div>

      <div
        *ngIf="errorMessage()"
        class="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-medium"
      >
        {{ errorMessage() }}
      </div>

      <div>
        <label class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">{{
          i18n.t('auth.full_name')
        }}</label>
        <input
          type="text"
          formControlName="fullName"
          placeholder="Nguyễn Văn A"
          class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-800 focus:border-brand-500 focus:ring-1 focus:ring-brand-500 text-white placeholder-slate-500 text-sm outline-none transition-all"
        />
      </div>

      <div>
        <label class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
          >Email</label
        >
        <input
          type="email"
          formControlName="email"
          placeholder="you@company.com"
          class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-800 focus:border-brand-500 focus:ring-1 focus:ring-brand-500 text-white placeholder-slate-500 text-sm outline-none transition-all"
        />
      </div>

      <div>
        <label class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">{{
          i18n.t('auth.password')
        }}</label>
        <input
          type="password"
          formControlName="password"
          placeholder="••••••••"
          class="w-full px-4 py-2.5 rounded-xl bg-slate-900/80 border border-slate-800 focus:border-brand-500 focus:ring-1 focus:ring-brand-500 text-white placeholder-slate-500 text-sm outline-none transition-all"
        />
      </div>

      <button
        type="submit"
        [disabled]="registerForm.invalid || isLoading()"
        class="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-white font-semibold text-sm shadow-lg shadow-brand-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        <span
          *ngIf="isLoading()"
          class="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"
        ></span>
        {{ isLoading() ? '...' : i18n.t('auth.btn_register') }}
      </button>

      <p class="text-center text-xs text-slate-400">
        {{ i18n.t('auth.have_account') }}
        <a routerLink="/login" class="text-brand-400 font-semibold hover:underline">{{
          i18n.t('auth.login_link')
        }}</a>
      </p>
    </form>
  `,
})
export class RegisterComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  public i18n = inject(TranslationService);
  private router = inject(Router);

  public isLoading = signal(false);
  public errorMessage = signal<string | null>(null);

  public registerForm = this.fb.group({
    fullName: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  onSubmit(): void {
    if (this.registerForm.invalid) return;

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { fullName, email, password } = this.registerForm.value;
    this.authService
      .register({ fullName: fullName!, email: email!, password: password! })
      .subscribe({
        next: () => {
          this.isLoading.set(false);
          this.toastService.success(
            'Đăng ký tài khoản thành công! Vui lòng kiểm tra email chào mừng.',
          );
          this.router.navigate(['/dashboard']);
        },
        error: (err) => {
          this.isLoading.set(false);
          this.errorMessage.set(err.error?.message || 'Đăng ký thất bại. Vui lòng thử lại!');
          this.toastService.error(err.error?.message || 'Đăng ký thất bại.');
        },
      });
  }
}
