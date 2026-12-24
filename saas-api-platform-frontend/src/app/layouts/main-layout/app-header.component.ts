import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { OrgSwitcherComponent } from '../../core/components/org-switcher.component';
import { StatusService } from '../../core/services/status.service';
import { LanguagePickerComponent } from '../../core/components/language-picker.component';
import { TranslationService } from '../../core/services/translation.service';
import { STATUS_BADGES } from './gateway-status';
import { NotificationBellComponent } from './notification-bell.component';

/** Top bar: menu button (phones), gateway status, organization, notifications, language, docs, logout. */
@Component({
  selector: 'app-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, OrgSwitcherComponent, NotificationBellComponent, LanguagePickerComponent],
  template: `
    <header
      class="h-16 bg-slate-900/60 border-b border-slate-800/90 px-3 sm:px-6 flex items-center justify-between gap-2 backdrop-blur-xl shrink-0 z-10"
    >
      <div class="flex items-center gap-2 sm:gap-4 min-w-0">
        <button
          type="button"
          (click)="menu.emit()"
          [attr.aria-label]="i18n.t('nav.open_menu')"
          data-testid="menu-button"
          class="md:hidden p-2 rounded-xl bg-slate-800 border border-slate-700/80 text-slate-200"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M4 6h16M4 12h16M4 18h16"
            />
          </svg>
        </button>
        <a
          routerLink="/status"
          target="_blank"
          class="hidden sm:inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border transition-all"
          [class]="badge().tone"
        >
          <span class="w-2 h-2 rounded-full animate-pulse" [class]="badge().dot"></span>
          {{ i18n.t(badge().key) }}
        </a>
      </div>

      <div class="flex items-center gap-2 sm:gap-3">
        <app-org-switcher></app-org-switcher>
        <app-notification-bell></app-notification-bell>

        <app-language-picker [compact]="true" />

        <a
          [href]="swaggerUrl"
          target="_blank"
          rel="noopener"
          class="hidden lg:inline-flex px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all items-center gap-1.5 border border-slate-700/80 hover:border-slate-600"
        >
          {{ i18n.t('btn.docs') }}
        </a>

        <button
          type="button"
          (click)="logout.emit()"
          class="hidden sm:flex px-3.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 hover:text-rose-200 border border-rose-500/30 items-center gap-1.5 text-xs font-bold transition-all"
        >
          {{ i18n.t('btn.logout') }}
        </button>
      </div>
    </header>
  `,
})
export class AppHeaderComponent {
  readonly i18n = inject(TranslationService);
  private readonly status = inject(StatusService);

  readonly menu = output<void>();
  readonly logout = output<void>();

  /** The API reference is the backend's Swagger UI. */
  readonly swaggerUrl = environment.apiBaseUrl.startsWith('http')
    ? `${new URL(environment.apiBaseUrl).origin}/docs`
    : '/docs';

  readonly badge = computed(() => STATUS_BADGES[this.status.overall()]);

  constructor() {
    // While the header is there, so is the console; the dot in the menu follows too.
    this.status.watch().pipe(takeUntilDestroyed()).subscribe();
  }
}
