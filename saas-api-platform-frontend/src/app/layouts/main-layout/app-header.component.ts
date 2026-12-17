import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { switchMap, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import { OrgSwitcherComponent } from '../../core/components/org-switcher.component';
import { PublicStatusData } from '../../core/models';
import { StatusService } from '../../core/services/status.service';
import { TranslationService } from '../../core/services/translation.service';
import { NotificationBellComponent } from './notification-bell.component';

type GatewayStatus = PublicStatusData['overallStatus'] | 'UNKNOWN';

const BADGES: Record<GatewayStatus, { key: string; tone: string; dot: string }> = {
  ALL_SYSTEMS_OPERATIONAL: {
    key: 'status.operational',
    tone: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    dot: 'bg-emerald-400',
  },
  DEGRADED_PERFORMANCE: {
    key: 'status.degraded',
    tone: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    dot: 'bg-amber-400',
  },
  MAJOR_OUTAGE: {
    key: 'status.outage',
    tone: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    dot: 'bg-rose-500',
  },
  UNKNOWN: {
    key: 'status.unknown',
    tone: 'bg-slate-800 text-slate-400 border-slate-700',
    dot: 'bg-slate-500',
  },
};

/** Top bar: menu button (phones), gateway status, organization, notifications, language, docs, logout. */
@Component({
  selector: 'app-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, OrgSwitcherComponent, NotificationBellComponent],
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

        <button
          type="button"
          (click)="i18n.toggleLanguage()"
          class="px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 border border-slate-700/80 flex items-center gap-2 transition-all hover:border-slate-600"
        >
          <span class="hidden lg:inline">{{
            i18n.currentLang() === 'vi' ? '🇻🇳 Tiếng Việt' : '🇬🇧 English'
          }}</span>
          <span class="text-[10px] text-brand-400 font-mono uppercase">{{
            i18n.currentLang() === 'vi' ? 'VI' : 'EN'
          }}</span>
        </button>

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
export class AppHeaderComponent implements OnInit {
  readonly i18n = inject(TranslationService);
  private readonly statusService = inject(StatusService);
  private readonly destroyRef = inject(DestroyRef);

  readonly menu = output<void>();
  readonly logout = output<void>();

  /** The API reference is the backend's Swagger UI. */
  readonly swaggerUrl = environment.apiBaseUrl.startsWith('http')
    ? `${new URL(environment.apiBaseUrl).origin}/docs`
    : '/docs';

  private readonly status = signal<GatewayStatus>('UNKNOWN');
  /** Badge driven by GET /public/status, refreshed every minute. */
  readonly badge = computed(() => BADGES[this.status()]);

  ngOnInit(): void {
    timer(0, 60_000)
      .pipe(
        switchMap(() => this.statusService.getPublicStatus()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (res) => this.status.set(res.data.overallStatus),
        error: () => this.status.set('UNKNOWN'),
      });
  }
}
