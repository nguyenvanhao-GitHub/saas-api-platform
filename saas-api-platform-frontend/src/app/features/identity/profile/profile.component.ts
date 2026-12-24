import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { User } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { UserService } from '../../../core/services/user.service';
import { Action } from '../../../core/utils/action';
import { loader } from '../../../core/utils/loader';
import { EmailActionsComponent } from '../../auth/email-actions.component';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    EmailActionsComponent,
    FormsModule,
    HasPermissionDirective,
    LoadStateComponent,
    LocalizedDatePipe,
    RouterLink,
  ],
  template: `
    <div class="space-y-8 max-w-5xl">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">{{ i18n.t('profile.title') }}</h1>
        <p class="text-sm text-slate-400 mt-1">{{ i18n.t('profile.subtitle') }}</p>
      </div>

      <app-email-actions />

      <app-load-state [of]="profileLoad" (retry)="loadProfile()">
        @if (profile(); as user) {
          <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div
              class="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4 flex flex-col justify-between"
            >
              <div class="space-y-4">
                <div class="flex items-center gap-4">
                  <div
                    aria-hidden="true"
                    class="w-14 h-14 shrink-0 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-600 border border-brand-500/30 flex items-center justify-center font-bold text-white text-xl shadow-lg shadow-brand-500/20"
                  >
                    {{ user.fullName.charAt(0) }}
                  </div>
                  <div class="min-w-0">
                    <h2 class="font-bold text-base text-white break-words">{{ user.fullName }}</h2>
                    <span
                      class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-500/10 text-brand-400 border border-brand-500/20"
                    >
                      {{ i18n.t('role.' + user.role) }}
                    </span>
                  </div>
                </div>

                <dl class="pt-4 border-t border-slate-800/80 space-y-2.5 text-xs">
                  <div class="flex justify-between">
                    <dt class="text-slate-400">{{ i18n.t('profile.status') }}:</dt>
                    <dd class="text-emerald-400 font-semibold">
                      {{ i18n.t('profile.active_status') }}
                    </dd>
                  </div>
                  <div class="flex justify-between">
                    <dt class="text-slate-400">{{ i18n.t('profile.joined_date') }}:</dt>
                    <dd class="text-slate-300">{{ user.createdAt | appDate: 'mediumDate' }}</dd>
                  </div>
                </dl>
              </div>

              <a
                *appHasPermission="'apikey:read'"
                routerLink="/api-keys"
                class="block p-3.5 rounded-xl bg-slate-950 border border-slate-900 text-xs text-brand-400 hover:text-brand-300"
              >
                {{ i18n.t('profile.keys_link') }}
              </a>
            </div>

            <div class="lg:col-span-2 space-y-6">
              <form
                ngNativeValidate
                (ngSubmit)="updateProfile()"
                class="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4"
              >
                <h2 class="text-base font-bold text-white">{{ i18n.t('profile.info_title') }}</h2>
                <label class="field-label">
                  {{ i18n.t('profile.registered_email') }}
                  <input [value]="user.email" disabled class="field font-mono" />
                </label>
                <label class="field-label">
                  {{ i18n.t('profile.full_name') }}
                  <input
                    name="fullName"
                    required
                    minlength="2"
                    maxlength="100"
                    autocomplete="name"
                    [(ngModel)]="fullName"
                    [placeholder]="i18n.t('profile.name_placeholder')"
                    class="field"
                  />
                </label>
                <button type="submit" [disabled]="saving.busy()" class="btn-main">
                  {{ i18n.t('btn.save') }}
                </button>
              </form>

              <form
                ngNativeValidate
                (ngSubmit)="changePassword()"
                class="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4"
              >
                <h2 class="text-base font-bold text-white">{{ i18n.t('profile.pass_title') }}</h2>
                <!-- Tells a password manager whose password changes. -->
                <input
                  type="text"
                  autocomplete="username"
                  readonly
                  hidden
                  [value]="user.email"
                  aria-hidden="true"
                />
                <label class="field-label">
                  {{ i18n.t('profile.current_pass') }}
                  <input
                    type="password"
                    name="currentPassword"
                    required
                    maxlength="72"
                    autocomplete="current-password"
                    [(ngModel)]="currentPass"
                    class="field"
                  />
                </label>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label class="field-label">
                    {{ i18n.t('profile.new_pass') }}
                    <input
                      type="password"
                      name="newPassword"
                      required
                      minlength="8"
                      maxlength="72"
                      pattern="(?=.*[A-Za-z])(?=.*[0-9]).*"
                      [title]="i18n.t('profile.password_rule')"
                      autocomplete="new-password"
                      [(ngModel)]="newPass"
                      class="field"
                    />
                  </label>
                  <label class="field-label">
                    {{ i18n.t('profile.confirm_pass') }}
                    <input
                      type="password"
                      name="confirmPassword"
                      required
                      maxlength="72"
                      autocomplete="new-password"
                      [(ngModel)]="confirmPass"
                      class="field"
                    />
                  </label>
                </div>
                <p class="text-xs text-slate-400">{{ i18n.t('profile.password_rule') }}</p>
                <button type="submit" [disabled]="saving.busy()" class="btn-plain">
                  {{ i18n.t('profile.change_pass_btn') }}
                </button>
              </form>
            </div>
          </div>
        }
      </app-load-state>
    </div>
  `,
})
export class ProfileComponent implements OnInit {
  private readonly userService = inject(UserService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  protected readonly i18n = inject(TranslationService);

  protected readonly profile = signal<User | null>(null);
  protected readonly profileLoad = loader();
  protected readonly saving = new Action();
  protected fullName = '';
  protected currentPass = '';
  protected newPass = '';
  protected confirmPass = '';

  ngOnInit(): void {
    this.loadProfile();
  }

  protected loadProfile(): void {
    this.profileLoad.run(this.userService.getMyProfile(), ({ data }) => {
      this.profile.set(data);
      this.fullName = data.fullName;
    });
  }

  protected updateProfile(): void {
    this.saving.run(this.userService.updateProfile({ fullName: this.fullName.trim() }), {
      next: ({ data }) => {
        this.profile.set(data);
        this.fullName = data.fullName;
        this.auth.rename(data.fullName);
        this.toast.success(this.i18n.t('profile.updated'));
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('profile.update_failed')),
    });
  }

  protected changePassword(): void {
    if (this.newPass !== this.confirmPass) {
      this.toast.error(this.i18n.t('profile.password_mismatch'));
      return;
    }
    const passwords = { currentPassword: this.currentPass, newPassword: this.newPass };
    this.saving.run(this.auth.changePassword(passwords), {
      next: () => {
        this.toast.success(this.i18n.t('profile.password_changed_here'));
        this.currentPass = '';
        this.newPass = '';
        this.confirmPass = '';
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('profile.password_failed')),
    });
  }
}
