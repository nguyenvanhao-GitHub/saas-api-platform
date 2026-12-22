import { Component, inject, signal } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { TranslationService } from '../../core/services/translation.service';
import { AccessIconComponent } from './access-icon.component';

@Component({
  selector: 'app-email-actions',
  host: { class: 'block' },
  standalone: true,
  imports: [FormsModule, AccessIconComponent],
  template: `
    <section class="glass-panel rounded-2xl p-5 sm:p-6">
      <div class="flex flex-wrap justify-between items-center gap-4">
        <h2 class="flex items-center gap-3 font-bold text-white">
          <span class="rounded-xl p-2.5 bg-sky-400/10 text-sky-300"
            ><app-access-icon name="mail"
          /></span>
          {{ i18n.t('mail.manage') }}
        </h2>
        <div class="inline-flex rounded-xl bg-slate-950/70 p-1 text-xs font-semibold">
          @for (action of modes; track action) {
            <button
              class="px-3 py-2.5 rounded-lg text-slate-300 aria-pressed:bg-slate-700 aria-pressed:text-white"
              type="button"
              [disabled]="busy()"
              [attr.aria-pressed]="mode() === action"
              (click)="choose(action)"
            >
              {{ i18n.t(action === 'verify-email' ? 'mail.verify' : 'mail.invite') }}
            </button>
          }
        </div>
      </div>
      <form (ngSubmit)="confirm()" class="mt-5">
        <div class="flex items-center justify-between gap-2 text-sm mb-2">
          <label class="text-slate-200" for="email-action">{{ i18n.t('mail.code') }}</label>
          @if (mode() === 'verify-email') {
            <button
              type="button"
              class="min-h-8 text-sky-300 text-xs font-semibold disabled:opacity-60 hover:underline"
              [disabled]="busy()"
              (click)="send()"
            >
              {{ i18n.t('mail.send') }}
            </button>
          }
        </div>
        <div class="flex flex-col sm:flex-row gap-3">
          <input
            id="email-action"
            autocomplete="one-time-code"
            autocapitalize="none"
            spellcheck="false"
            maxlength="64"
            class="min-w-0 flex-1 text-sm rounded-xl bg-slate-950/60 text-white border border-slate-700 focus:border-sky-400 px-4 py-3 outline-none"
            name="token"
            [(ngModel)]="token"
          />
          <button
            type="submit"
            class="bg-blue-600 hover:bg-blue-500 rounded-xl py-3 px-6 text-sm font-semibold text-white disabled:opacity-50"
            [disabled]="busy() || !token.trim()"
          >
            {{ i18n.t(mode() === 'verify-email' ? 'mail.verify' : 'mail.invite') }}
          </button>
        </div>
        <p role="status" class="text-sm mt-3" [class]="failed() ? 'text-rose-300' : 'text-sky-300'">
          {{ feedback() }}
        </p>
      </form>
    </section>
  `,
})
export class EmailActionsComponent {
  readonly i18n = inject(TranslationService);
  private readonly auth = inject(AuthService);
  readonly modes = ['verify-email', 'accept-invitation'] as const;
  readonly mode = signal<(typeof this.modes)[number]>('verify-email');
  token = '';
  readonly busy = signal(false);
  readonly feedback = signal('');
  readonly failed = signal(false);
  choose(action: (typeof this.modes)[number]) {
    if (action !== this.mode()) {
      this.feedback.set('');
      this.token = '';
      this.mode.set(action);
    }
  }
  send() {
    this.post('request-verification', 'mail.sent');
  }
  confirm() {
    if (this.token.trim()) this.post(this.mode(), 'mail.done');
  }
  private post(action: 'request-verification' | (typeof this.modes)[number], message: string) {
    if (this.busy()) return;
    this.failed.set(false);
    this.busy.set(true);
    this.feedback.set('');
    this.auth
      .submitEmailAction(action, this.token.trim())
      .pipe(finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.feedback.set(this.i18n.t(message));
          this.token = '';
        },
        error: () => {
          this.failed.set(true);
          this.feedback.set(
            this.i18n.t(action === 'request-verification' ? 'access.unavailable' : 'mail.error'),
          );
        },
      });
  }
}
