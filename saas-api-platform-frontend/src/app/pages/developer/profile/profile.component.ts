import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { UserService } from '../../../core/services/user.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { User } from '../../../core/models';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="space-y-8 max-w-5xl">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">{{ i18n.t('profile.title') }}</h1>
        <p class="text-sm text-slate-400 mt-1">{{ i18n.t('profile.subtitle') }}</p>
      </div>

      <!-- Account Details & Password Form Grid -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Account Overview Card -->
        <div
          class="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4 flex flex-col justify-between"
        >
          <div class="space-y-4">
            <div class="flex items-center gap-4">
              <div
                class="w-14 h-14 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-600 border border-brand-500/30 flex items-center justify-center font-bold text-white text-xl shadow-lg shadow-brand-500/20"
              >
                {{ profile()?.fullName?.charAt(0) || 'U' }}
              </div>
              <div>
                <h3 class="font-bold text-base text-white">{{ profile()?.fullName }}</h3>
                <span
                  class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-500/10 text-brand-400 border border-brand-500/20"
                >
                  {{ profile()?.role || 'USER' }}
                </span>
              </div>
            </div>

            <div class="pt-4 border-t border-slate-800/80 space-y-2.5 text-xs">
              <div class="flex justify-between">
                <span class="text-slate-400">{{ i18n.t('profile.status') }}:</span>
                <span class="text-emerald-400 font-semibold">{{
                  i18n.t('profile.active_status')
                }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-400">{{ i18n.t('profile.joined_date') }}:</span>
                <span class="text-slate-300 font-mono">{{
                  profile()?.createdAt | date: 'dd/MM/yyyy'
                }}</span>
              </div>
            </div>
          </div>

          <a
            routerLink="/api-keys"
            class="block p-3.5 rounded-xl bg-slate-950 border border-slate-900 text-xs text-brand-400 hover:text-brand-300"
          >
            API key thuộc về tổ chức, quản lý tại trang API keys →
          </a>
        </div>

        <!-- Form Column -->
        <div class="lg:col-span-2 space-y-6">
          <!-- Update Profile Card -->
          <div class="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
            <h3 class="text-base font-bold text-white">{{ i18n.t('profile.info_title') }}</h3>

            <div>
              <label
                class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                >{{ i18n.t('profile.registered_email') }}</label
              >
              <input
                [value]="profile()?.email"
                disabled
                class="w-full px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 text-xs font-mono cursor-not-allowed"
              />
            </div>

            <div>
              <label
                class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                >{{ i18n.t('profile.full_name') }}</label
              >
              <input
                [(ngModel)]="fullName"
                placeholder="Nhập họ và tên..."
                class="w-full px-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
              />
            </div>

            <button
              (click)="updateProfile()"
              class="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20 transition-all"
            >
              {{ i18n.t('btn.save') }}
            </button>
          </div>

          <!-- Change Password Card -->
          <div class="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
            <h3 class="text-base font-bold text-white">{{ i18n.t('profile.pass_title') }}</h3>

            <div>
              <label
                class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                >{{ i18n.t('profile.current_pass') }}</label
              >
              <input
                type="password"
                [(ngModel)]="currentPass"
                placeholder="••••••••"
                class="w-full px-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                  >{{ i18n.t('profile.new_pass') }}</label
                >
                <input
                  type="password"
                  [(ngModel)]="newPass"
                  placeholder="••••••••"
                  class="w-full px-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
                />
              </div>
              <div>
                <label
                  class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                  >{{ i18n.t('profile.confirm_pass') }}</label
                >
                <input
                  type="password"
                  [(ngModel)]="confirmPass"
                  placeholder="••••••••"
                  class="w-full px-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
                />
              </div>
            </div>

            <button
              (click)="changePassword()"
              class="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-700 transition-all"
            >
              {{ i18n.t('profile.change_pass_btn') }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class ProfileComponent implements OnInit {
  private userService = inject(UserService);
  private toastService = inject(ToastService);
  public i18n = inject(TranslationService);

  public profile = signal<User | null>(null);
  public fullName = '';
  public currentPass = '';
  public newPass = '';
  public confirmPass = '';

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.userService.getMyProfile().subscribe({
      next: (res) => {
        this.profile.set(res.data);
        this.fullName = res.data.fullName;
      },
    });
  }

  updateProfile(): void {
    if (!this.fullName.trim()) {
      this.toastService.warning('Họ và tên không được để trống!');
      return;
    }
    this.userService.updateProfile({ fullName: this.fullName }).subscribe({
      next: () => this.toastService.success('Cập nhật hồ sơ tài khoản thành công!'),
      error: (err) => this.toastService.error(err.error?.message || 'Lỗi khi cập nhật hồ sơ'),
    });
  }

  changePassword(): void {
    if (!this.currentPass || !this.newPass) {
      this.toastService.warning('Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới!');
      return;
    }
    if (this.newPass !== this.confirmPass) {
      this.toastService.error('Mật khẩu xác nhận không khớp với mật khẩu mới!');
      return;
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/.test(this.newPass)) {
      this.toastService.warning('Mật khẩu cần 8–72 ký tự, gồm ít nhất một chữ cái và một chữ số');
      return;
    }

    this.userService
      .changePassword({ currentPassword: this.currentPass, newPassword: this.newPass })
      .subscribe({
        next: () => {
          this.toastService.success('Đổi mật khẩu bảo mật thành công!');
          this.currentPass = '';
          this.newPass = '';
          this.confirmPass = '';
        },
        error: (err) => this.toastService.error(err.error?.message || 'Lỗi khi đổi mật khẩu'),
      });
  }
}
