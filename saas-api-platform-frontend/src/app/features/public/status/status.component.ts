import { Component, computed, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap, timer } from 'rxjs';

import { RouterLink } from '@angular/router';
import { StatusService } from '../../../core/services/status.service';
import { LanguagePickerComponent } from '../../../core/components/language-picker.component';
import { TranslationService } from '../../../core/services/translation.service';
import { PublicStatusData } from '../../../core/models';

type OverallStatus = PublicStatusData['overallStatus'] | 'CHECKING' | 'UNREACHABLE';

const GREEN = {
  banner: 'bg-emerald-500/10 border-emerald-500/30',
  dot: 'bg-emerald-400',
  text: 'text-emerald-400',
};
const AMBER = {
  banner: 'bg-amber-500/10 border-amber-500/30',
  dot: 'bg-amber-400',
  text: 'text-amber-400',
};
const RED = {
  banner: 'bg-rose-500/10 border-rose-500/30',
  dot: 'bg-rose-500',
  text: 'text-rose-400',
};
const GREY = {
  banner: 'bg-slate-800/60 border-slate-700',
  dot: 'bg-slate-500',
  text: 'text-slate-300',
};

/** Only an answer from the API may turn the banner green. */
const BANNERS: Record<OverallStatus, { title: string; tone: typeof GREEN }> = {
  ALL_SYSTEMS_OPERATIONAL: { title: 'status_page.all_operational', tone: GREEN },
  DEGRADED_PERFORMANCE: { title: 'status_page.degraded', tone: AMBER },
  MAJOR_OUTAGE: { title: 'status_page.outage', tone: RED },
  UNREACHABLE: { title: 'status_page.unreachable', tone: RED },
  CHECKING: { title: 'status_page.checking', tone: GREY },
};

@Component({
  selector: 'app-public-status',
  standalone: true,
  imports: [RouterLink, LanguagePickerComponent],
  template: `
    <div
      class="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-12 antialiased selection:bg-brand-500 selection:text-white"
    >
      <div class="max-w-4xl mx-auto space-y-8">
        <!-- Header Brand & Back to App -->
        <div class="flex items-center justify-between border-b border-slate-800/80 pb-6">
          <div class="flex items-center gap-3">
            <div
              class="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-brand-500/20"
            >
              <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  d="M13 10V3L4 14h7v7l9-11h-7z"
                />
              </svg>
            </div>
            <div>
              <h1 class="font-bold text-lg text-white">{{ i18n.t('status_page.title') }}</h1>
              <p class="text-xs text-slate-400 font-mono">{{ i18n.t('status_page.subtitle') }}</p>
            </div>
          </div>

          <div class="flex items-center gap-3">
            <app-language-picker />
            <a
              routerLink="/dashboard"
              class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20 transition-all"
            >
              {{ i18n.t('status_page.back_to_portal') }}
            </a>
          </div>
        </div>

        <!-- Overall Status Banner -->
        <div
          role="status"
          class="p-6 rounded-2xl shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 border"
          [class]="banner().tone.banner"
        >
          <div class="flex items-center gap-4">
            <div class="w-4 h-4 rounded-full animate-ping" [class]="banner().tone.dot"></div>
            <div>
              <h2 class="text-lg font-bold" [class]="banner().tone.text">
                {{ i18n.t(banner().title) }}
              </h2>
              <p class="text-xs text-slate-300 mt-0.5">
                {{
                  i18n.t(
                    overall() === 'UNREACHABLE'
                      ? 'status_page.unreachable_desc'
                      : 'status_page.all_operational_desc'
                  )
                }}
              </p>
            </div>
          </div>
          <div class="text-right">
            <span class="text-xs text-slate-400 block">{{
              i18n.t('status_page.overall_uptime')
            }}</span>
            <span class="text-xl font-bold font-mono text-white">{{
              statusData()?.overallUptime || '—'
            }}</span>
          </div>
        </div>

        <!-- Key Metrics Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="glass-panel p-5 rounded-2xl border border-slate-800 space-y-1">
            <span class="text-xs text-slate-400 font-medium">{{
              i18n.t('status_page.services_monitored')
            }}</span>
            <p class="text-2xl font-bold text-emerald-400 font-mono">
              {{ statusData()?.servicesCount ?? '—' }}
            </p>
            <p class="text-[10px] text-slate-500">PostgreSQL, Redis, MongoDB, gateway</p>
          </div>
          <div class="glass-panel p-5 rounded-2xl border border-slate-800 space-y-1">
            <span class="text-xs text-slate-400 font-medium">{{
              i18n.t('status_page.avg_latency')
            }}</span>
            <p class="text-2xl font-bold text-brand-400 font-mono">
              {{ statusData()?.avgLatencyMs ?? '—' }} ms
            </p>
            <p class="text-[10px] text-slate-500">{{ i18n.t('status_page.global_edge') }}</p>
          </div>
          <div class="glass-panel p-5 rounded-2xl border border-slate-800 space-y-1">
            <span class="text-xs text-slate-400 font-medium">{{
              i18n.t('status_page.active_services')
            }}</span>
            <p class="text-2xl font-bold text-indigo-400 font-mono">
              {{ operationalCount() }} / {{ statusData()?.servicesCount ?? '—' }}
            </p>
            <p class="text-[10px] text-slate-500">{{ i18n.t('status_page.fully_monitored') }}</p>
          </div>
        </div>

        <!-- Services Breakdown List -->
        <div
          class="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-2xl space-y-0"
        >
          <div
            class="p-4 bg-slate-900/80 border-b border-slate-800 text-xs font-bold text-slate-300 uppercase tracking-wider"
          >
            {{ i18n.t('status_page.service_status_breakdown') }}
          </div>
          <div class="divide-y divide-slate-800/60">
            @for (s of statusData()?.services; track s.name) {
              <div
                class="p-4.5 px-6 flex items-center justify-between hover:bg-slate-900/30 transition-all"
              >
                <div class="flex items-center gap-3.5">
                  <div class="w-2.5 h-2.5 rounded-full" [class]="dotClass(s.status)"></div>
                  <div>
                    <span class="text-sm font-semibold text-white block">{{ s.name }}</span>
                    <span class="text-[11px] text-slate-500 font-mono uppercase">{{
                      s.category
                    }}</span>
                  </div>
                </div>
                <div class="flex items-center gap-6">
                  <span class="text-xs font-mono text-slate-400 hidden sm:inline"
                    >{{ s.latencyMs }} ms</span
                  >
                  <span
                    class="px-2.5 py-1 rounded-full text-xs font-semibold border"
                    [class]="badgeClass(s.status)"
                  >
                    {{ i18n.t('health.' + s.status) }}
                  </span>
                </div>
              </div>
            }
          </div>
        </div>

        <!-- Footer -->
        <div class="text-center text-xs text-slate-500 pt-6 font-mono">
          {{ i18n.t('status_page.powered_by') }} &bull; {{ i18n.t('status_page.auto_refreshed') }}
        </div>
      </div>
    </div>
  `,
})
export class PublicStatusComponent implements OnInit {
  private statusService = inject(StatusService);
  public i18n = inject(TranslationService);
  private destroyRef = inject(DestroyRef);

  /** Null until the API answers, and again when it stops answering: old results prove nothing. */
  public statusData = signal<PublicStatusData | null>(null);
  private readonly unreachable = signal(false);
  public overall = computed<OverallStatus>(
    () => this.statusData()?.overallStatus ?? (this.unreachable() ? 'UNREACHABLE' : 'CHECKING'),
  );
  public banner = computed(() => BANNERS[this.overall()]);
  public operationalCount = computed(
    () => this.statusData()?.services.filter((s) => s.status === 'OPERATIONAL').length ?? '—',
  );

  dotClass(status: string): string {
    return status === 'OPERATIONAL'
      ? 'bg-emerald-400'
      : status === 'DEGRADED'
        ? 'bg-amber-400'
        : 'bg-rose-500';
  }

  badgeClass(status: string): string {
    return status === 'OPERATIONAL'
      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
      : status === 'DEGRADED'
        ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
        : 'bg-rose-500/10 text-rose-400 border-rose-500/20';
  }

  ngOnInit(): void {
    // The footer promises a 30-second refresh, so poll for real.
    timer(0, 30_000)
      .pipe(
        switchMap(() =>
          this.statusService.getPublicStatus().pipe(
            map((res): PublicStatusData | null => res.data),
            // Caught per request: an error reaching the timer would stop the refresh for good.
            catchError(() => of(null)),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((data) => {
        this.statusData.set(data);
        this.unreachable.set(data === null);
      });
  }
}
