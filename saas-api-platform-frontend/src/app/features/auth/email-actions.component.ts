import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { OrganizationSummary } from '../../core/models';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { TranslationService } from '../../core/services/translation.service';
import { Action } from '../../core/utils/action';
import { reenter } from '../../core/utils/reenter';
import { AccessIconComponent } from './access-icon.component';

type Mode = 'verify' | 'invite';

/** What the links in our emails carry, see gmail-delivery.ts: "/profile#invite=<code>". */
const LINK = /^(verify|invite)=([a-f0-9]{64})$/;

/** Takes the code from an email: it proves the address, or lets the user join an organization. */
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
          {{ i18n.t(modes().length > 1 ? 'mail.manage' : 'mail.join') }}
        </h2>
        @if (modes().length > 1) {
          <div class="inline-flex rounded-xl bg-slate-950/70 p-1 text-xs font-semibold">
            @for (action of modes(); track action) {
              <button
                class="px-3 py-2.5 rounded-lg text-slate-300 aria-pressed:bg-slate-700 aria-pressed:text-white"
                type="button"
                [disabled]="sending.busy()"
                [attr.aria-pressed]="mode() === action"
                (click)="choose(action)"
              >
                {{ i18n.t('mail.' + action) }}
              </button>
            }
          </div>
        }
      </div>
      <form (ngSubmit)="confirm()" class="mt-5">
        <div class="flex items-center justify-between gap-2 text-sm mb-2">
          <label class="text-slate-200" for="email-action">{{ i18n.t('mail.code') }}</label>
          @if (mode() === 'verify') {
            <button
              type="button"
              class="min-h-8 text-sky-300 text-xs font-semibold disabled:opacity-60 hover:underline"
              [disabled]="sending.busy()"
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
            [disabled]="sending.busy() || !token.trim()"
          >
            {{ i18n.t('mail.' + mode()) }}
          </button>
        </div>
        <p role="status" class="text-sm mt-3" [class]="failed() ? 'text-rose-300' : 'text-sky-300'">
          {{ feedback() }}
        </p>
      </form>
      @if (joined(); as organization) {
        <button
          type="button"
          class="btn-main mt-3"
          [disabled]="sending.busy()"
          (click)="open(organization)"
        >
          {{ i18n.t('mail.open_organization', { name: organization.name }) }}
        </button>
      }
    </section>
  `,
})
export class EmailActionsComponent {
  protected readonly i18n = inject(TranslationService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  /** Without an address to verify, only invitations are left. */
  protected readonly modes = computed((): Mode[] =>
    this.auth.currentUser()?.verificationRequired || this.mode() === 'verify'
      ? ['verify', 'invite']
      : ['invite'],
  );
  protected readonly mode = signal<Mode>(
    this.auth.currentUser()?.verificationRequired ? 'verify' : 'invite',
  );
  protected token = '';
  protected readonly sending = new Action();
  protected readonly feedback = signal('');
  protected readonly failed = signal(false);
  protected readonly joined = signal<OrganizationSummary | null>(null);

  constructor() {
    const route = inject(ActivatedRoute);
    const [, mode, token] = LINK.exec(route.snapshot.fragment ?? '') ?? [];
    if (!token) return;
    this.mode.set(mode as Mode);
    this.token = token;
    // The code is for one use by one person: it must not stay in the address or the history.
    void this.router.navigate([], { relativeTo: route, replaceUrl: true });
  }

  protected choose(action: Mode): void {
    if (action === this.mode()) return;
    this.feedback.set('');
    this.token = '';
    this.mode.set(action);
  }

  protected send(): void {
    this.run(this.auth.requestVerification(), 'access.unavailable', () =>
      this.feedback.set(this.i18n.t('mail.sent')),
    );
  }

  protected confirm(): void {
    const token = this.token.trim();
    if (!token) return;
    if (this.mode() === 'verify') {
      this.run(this.auth.verifyEmail(token), 'mail.error', () => {
        this.token = '';
        this.feedback.set(this.i18n.t('mail.verified'));
      });
      return;
    }
    this.run(this.auth.acceptInvitation(token), 'mail.error', (organization) => {
      this.token = '';
      this.joined.set(organization);
      this.feedback.set(this.i18n.t('mail.joined', { name: organization.name }));
    });
  }

  protected open({ id, name }: OrganizationSummary): void {
    this.run(this.auth.switchOrganization(id), 'org.switch_failed', () => {
      this.toast.success(this.i18n.t('org.switched', { name }));
      void reenter(this.router, '/dashboard');
    });
  }

  private run<T>(request: Observable<T>, failure: string, done: (value: T) => void): void {
    this.failed.set(false);
    this.feedback.set('');
    this.sending.run(request, {
      next: done,
      error: (error: unknown) => {
        this.failed.set(true);
        this.feedback.set(this.toast.reason(error, this.i18n.t(failure)));
      },
    });
  }
}
