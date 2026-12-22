import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { OrganizationSummary } from '../models';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { TranslationService } from '../services/translation.service';

/** Empty page inside the console, see app.routes.ts. */
export const SWITCHING_ORGANIZATION_URL = '/switching-organization';

/** Header dropdown to move the session into another organization the user belongs to. */
@Component({
  selector: 'app-org-switcher',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="relative">
      <button
        (click)="toggle()"
        class="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs text-slate-200"
      >
        <span
          class="w-5 h-5 rounded-md bg-gradient-to-tr from-brand-600 to-indigo-600 flex items-center justify-center text-[10px] font-bold text-white"
        >
          {{ auth.organization()?.name?.charAt(0) ?? '?' }}
        </span>
        <span class="max-w-[72px] sm:max-w-[140px] truncate">{{ auth.organization()?.name }}</span>
        @if (auth.organization(); as org) {
          <span class="hidden sm:inline text-[10px] text-slate-400">{{
            i18n.t('role.' + org.role)
          }}</span>
        }
      </button>

      @if (open()) {
        <div
          class="absolute right-0 mt-2 w-64 rounded-xl border border-slate-700 bg-slate-900 shadow-xl z-50 p-1"
        >
          @for (org of organizations(); track org.id) {
            <button
              (click)="switchTo(org)"
              [disabled]="org.id === auth.organization()?.id"
              class="w-full flex items-center justify-between px-3 py-2 rounded-lg text-left text-xs hover:bg-slate-800 disabled:opacity-60"
            >
              <span class="text-slate-200 truncate">{{ org.name }}</span>
              <span class="text-[10px] text-slate-400">{{ i18n.t('role.' + org.role) }}</span>
            </button>
          } @empty {
            <div class="px-3 py-2 text-xs text-slate-400">{{ i18n.t('org.loading') }}</div>
          }
        </div>
      }
    </div>
  `,
})
export class OrgSwitcherComponent {
  protected readonly i18n = inject(TranslationService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  protected readonly open = signal(false);
  protected readonly organizations = signal<OrganizationSummary[]>([]);

  toggle(): void {
    this.open.update((value) => !value);
    if (this.open()) {
      this.auth
        .listOrganizations()
        .subscribe({ next: (orgs) => this.organizations.set(orgs), error: () => undefined });
    }
  }

  switchTo(org: OrganizationSummary): void {
    this.auth.switchOrganization(org.id).subscribe({
      next: () => {
        this.open.set(false);
        this.toast.success(this.i18n.t('org.switched', { name: org.name }));
        // Re-enter the current page so it reloads data for the new organization. The
        // detour must be an empty page: '/' redirects to the dashboard, and going from
        // there to the dashboard would keep the old page and its numbers.
        const url = this.router.url;
        void this.router
          .navigateByUrl(SWITCHING_ORGANIZATION_URL, { skipLocationChange: true })
          .then(() => this.router.navigateByUrl(url));
      },
      error: () => this.toast.error(this.i18n.t('org.switch_failed')),
    });
  }
}
