import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { environment } from '../../../../environments/environment';
import { DemoAccount } from '../../../../environments/demo-account';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <form [formGroup]="loginForm" (ngSubmit)="onSubmit()" class="space-y-5">
      <div>
        <h3 class="text-xl font-bold text-white mb-1">{{ i18n.t('auth.login_title') }}</h3>
        <p class="text-xs text-slate-400">{{ i18n.t('auth.login_sub') }}</p>
      </div>

      <div
        *ngIf="errorMessage()"
        class="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-medium"
      >
        {{ errorMessage() }}
      </div>

      <div>
        <label class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
          >Email</label
        >
        <input
          type="email"
          formControlName="email"
          placeholder="dev@saas-platform.com"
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
        [disabled]="loginForm.invalid || isLoading()"
        class="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-white font-semibold text-sm shadow-lg shadow-brand-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        <span
          *ngIf="isLoading()"
          class="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin"
        ></span>
        {{ isLoading() ? '...' : i18n.t('auth.btn_login') }}
      </button>

      <!-- Sign-in shortcuts: the accounts listed in the environment -->
      @if (demoAccounts.length > 0) {
        <div class="pt-4 border-t border-slate-800/80">
          <p class="text-xs text-slate-400 mb-2 font-medium">{{ i18n.t('auth.demo_hint') }}</p>
          <div class="grid grid-cols-2 gap-2">
            @for (account of demoAccounts; track account.email) {
              <button
                type="button"
                (click)="fillDemo(account)"
                class="p-2 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-brand-500/40 text-left text-xs transition-all"
              >
                <span
                  class="font-semibold block"
                  [class.text-brand-400]="account.tone === 'brand'"
                  [class.text-emerald-400]="account.tone === 'emerald'"
                  [class.text-rose-400]="account.tone === 'rose'"
                  >{{ account.label }}</span
                >
                <span class="text-[10px] text-slate-400 break-all">{{ account.email }}</span>
              </button>
            }
          </div>
        </div>
      }

      <p class="text-center text-xs text-slate-400">
        {{ i18n.t('auth.no_account') }}
        <a routerLink="/register" class="text-brand-400 font-semibold hover:underline">{{
          i18n.t('auth.reg_link')
        }}</a>
      </p>
    </form>
  `,
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  public i18n = inject(TranslationService);
  private router = inject(Router);

  public isLoading = signal(false);
  public errorMessage = signal<string | null>(null);

  public readonly demoAccounts: DemoAccount[] = environment.demoAccounts;

  public loginForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
  });

  fillDemo(account: DemoAccount): void {
    this.loginForm.patchValue({ email: account.email, password: account.password });
  }

  onSubmit(): void {
    if (this.loginForm.invalid) return;

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { email, password } = this.loginForm.value;
    this.authService.login({ email: email!, password: password! }).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        this.toastService.success('Đăng nhập thành công!');
        if (res.data.role === 'ADMIN') {
          this.router.navigate(['/admin/dashboard']);
        } else {
          this.router.navigate(['/dashboard']);
        }
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.error?.message || 'Đăng nhập thất bại. Vui lòng kiểm tra lại!');
        this.toastService.error('Đăng nhập thất bại. Vui lòng kiểm tra lại!');
      },
    });
  }
}
