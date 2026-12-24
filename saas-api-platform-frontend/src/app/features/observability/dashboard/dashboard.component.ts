import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ReportService } from '../../../core/services/report.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AnalyticsService } from '../../../core/services/analytics.service';
import { TrafficChartComponent } from '../../../core/components/traffic-chart.component';
import { AnalyticsOverview, DeveloperDashboard, UsageSummary } from '../../../core/models';
import { LocalizedNumberPipe, MoneyPipe } from '../../../core/pipes/localized-number.pipe';
import { GatewayApiService } from '../../gateway/gateway-api.service';
import { DashboardBillingComponent } from './dashboard-billing.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { loader } from '../../../core/utils/loader';

@Component({
  selector: 'app-developer-dashboard',
  standalone: true,
  imports: [
    CardTableDirective,
    DashboardBillingComponent,
    LoadStateComponent,
    LocalizedNumberPipe,
    MoneyPipe,
    RouterLink,
    TrafficChartComponent,
  ],
  template: `
    <div class="space-y-8">
      <!-- Welcome & Header Banner -->
      <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">
            {{ i18n.t('dashboard.welcome') }}, {{ authService.currentUser()?.fullName }} 👋
          </h1>
          <p class="text-sm text-slate-400 mt-1">{{ i18n.t('dashboard.subtitle') }}</p>
        </div>

        <div class="flex items-center gap-3">
          <button
            (click)="refreshStats()"
            class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700 transition-all flex items-center justify-center gap-2"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
            {{ i18n.t('btn.refresh') }}
          </button>
          <a
            routerLink="/playground"
            class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20 transition-all flex items-center justify-center gap-2"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
              />
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            {{ i18n.t('btn.open_playground') }}
          </a>
        </div>
      </div>

      <!-- Gateway quick start -->
      <div class="glass-panel p-6 rounded-2xl border border-slate-800">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div class="space-y-1">
            <span
              class="text-[11px] font-semibold text-brand-400 uppercase tracking-wider font-mono"
              >{{ i18n.t('dash.gateway_endpoint') }}</span
            >
            <p class="font-mono text-sm text-white break-all">
              {{ gatewayBase() }}/&lt;api&gt;/&lt;path&gt;
            </p>
            <p class="text-xs text-slate-400">
              {{
                i18n.t('dash.gateway_counts', {
                  apis: usage()?.upstreamApis ?? '—',
                  keys: usage()?.activeApiKeys ?? '—',
                })
              }}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <a
              routerLink="/apis"
              class="px-3.5 py-2 text-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
              >{{ i18n.t('dash.manage_apis') }}</a
            >
            <a
              routerLink="/api-keys"
              class="px-3.5 py-2 text-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold"
              >{{ i18n.t('keys.title') }}</a
            >
          </div>
        </div>
      </div>

      <!-- Realtime Metric Stats Grid -->
      <app-load-state [of]="usageLoad" (retry)="loadUsage()">
        <div class="grid grid-cols-1 md:grid-cols-4 gap-5">
          <!-- Total Requests -->
          <div class="glass-card p-5 rounded-2xl border border-slate-800">
            <div class="flex items-center justify-between mb-3">
              <span class="text-xs text-slate-400 font-semibold uppercase tracking-wider">{{
                i18n.t('dashboard.stat_total_requests')
              }}</span>
              <div
                class="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center"
              >
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                  />
                </svg>
              </div>
            </div>
            <div class="text-2xl font-bold text-white">
              {{ usage()?.totalRequests ?? 0 | appNumber }}
            </div>
            <p class="text-[11px] text-slate-400 mt-1">
              {{
                i18n.t('dash.last_24h_success', {
                  rate: (usage()?.successRate ?? 0 | appNumber) ?? '',
                })
              }}
            </p>
          </div>

          <!-- Requests This Minute -->
          <div class="glass-card p-5 rounded-2xl border border-slate-800">
            <div class="flex items-center justify-between mb-3">
              <span class="text-xs text-slate-400 font-semibold uppercase tracking-wider">{{
                i18n.t('dashboard.stat_requests_min')
              }}</span>
              <div
                class="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center"
              >
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
            </div>
            <div class="text-2xl font-bold text-emerald-400">
              {{ usage()?.requestsLastMinute ?? 0 | appNumber }}
              <span class="text-xs text-slate-400 font-normal">req</span>
            </div>
            <p class="text-[11px] text-slate-400 mt-1">{{ i18n.t('dash.last_60s') }}</p>
          </div>

          <!-- Latency -->
          <div class="glass-card p-5 rounded-2xl border border-slate-800">
            <div class="flex items-center justify-between mb-3">
              <span class="text-xs text-slate-400 font-semibold uppercase tracking-wider">{{
                i18n.t('dash.p95_latency')
              }}</span>
              <div
                class="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center"
              >
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                  />
                </svg>
              </div>
            </div>
            <div class="text-2xl font-bold text-white">
              {{ usage()?.p95LatencyMs ?? 0 | appNumber }}
              <span class="text-xs text-slate-400 font-normal">ms</span>
            </div>
            <p class="text-[11px] text-slate-400 mt-1">
              {{
                i18n.t('dash.latency_summary', {
                  avg: (usage()?.avgLatencyMs ?? 0 | appNumber) ?? '',
                  limited: (usage()?.rateLimited ?? 0 | appNumber) ?? '',
                })
              }}
            </p>
          </div>

          <!-- Total Spent -->
          <div class="glass-card p-5 rounded-2xl border border-slate-800">
            <div class="flex items-center justify-between mb-3">
              <span class="text-xs text-slate-400 font-semibold uppercase tracking-wider">{{
                i18n.t('dashboard.stat_spent')
              }}</span>
              <div
                class="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center"
              >
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
            </div>
            <div class="text-2xl font-bold text-white">
              {{ (dashboard()?.totalSpent | appMoney) ?? '—' }}
            </div>
            <p class="text-[11px] text-slate-400 mt-1">{{ i18n.t('dash.paid_invoices') }}</p>
          </div>
        </div>
      </app-load-state>
      <!-- Traffic of the last 24 hours -->
      <app-load-state [of]="trafficLoad" (retry)="loadTraffic()">
        <div class="space-y-8">
          <app-traffic-chart [points]="analytics()?.timeSeries ?? []"></app-traffic-chart>

          <!-- Response codes and the busiest endpoints -->
          @if (analytics()) {
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <!-- HTTP Status Breakdown -->
              <div class="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
                <div class="flex items-center justify-between">
                  <h3 class="font-bold text-base text-white">
                    {{ i18n.t('dash.status_breakdown') }}
                  </h3>
                  <span
                    class="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono"
                  >
                    {{
                      i18n.t('dash.success_rate', {
                        rate: (analytics()?.successRate ?? 0 | appNumber) ?? '',
                      })
                    }}
                  </span>
                </div>
                <div class="space-y-3 pt-2">
                  @for (bar of statusBars(); track bar.label) {
                    <div>
                      <div class="flex justify-between text-xs font-semibold mb-1">
                        <span [class]="bar.text">{{ i18n.t(bar.label) }}</span>
                        <span class="text-white font-mono">{{ bar.percent | appNumber }}%</span>
                      </div>
                      <div class="w-full bg-slate-900 h-2 rounded-full overflow-hidden">
                        <div
                          class="h-full rounded-full"
                          [class]="bar.fill"
                          [style.width.%]="bar.percent"
                        ></div>
                      </div>
                    </div>
                  }
                  <div
                    class="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-400"
                  >
                    <span
                      >{{ i18n.t('dash.avg_latency') }}
                      <strong class="text-brand-400 font-mono"
                        >{{ analytics()?.avgLatencyMs | appNumber }} ms</strong
                      ></span
                    >
                    <span
                      >{{ i18n.t('dash.rate_limited') }}
                      <strong class="text-amber-400 font-mono"
                        >{{ analytics()?.rateLimitBlocks | appNumber }} req</strong
                      ></span
                    >
                  </div>
                </div>
              </div>
              <!-- Top Consumed Endpoints -->
              <div
                class="lg:col-span-2 glass-panel p-6 rounded-2xl border border-slate-800 space-y-4"
              >
                <div class="flex items-center justify-between">
                  <h3 class="font-bold text-base text-white">{{ i18n.t('dash.top_endpoints') }}</h3>
                  <span class="text-xs text-slate-400">{{ i18n.t('dash.last_24h') }}</span>
                </div>
                <div appCardTable class="overflow-x-auto">
                  <table class="w-full text-left text-xs">
                    <thead
                      class="text-slate-400 uppercase tracking-wider font-semibold border-b border-slate-800"
                    >
                      <tr>
                        <th class="pb-2">{{ i18n.t('dash.th_endpoint') }}</th>
                        <th class="pb-2">{{ i18n.t('dash.th_category') }}</th>
                        <th class="pb-2 text-center">{{ i18n.t('dash.th_calls') }}</th>
                        <th class="pb-2 text-right">{{ i18n.t('dash.th_latency') }}</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-800/40">
                      @for (ep of analytics()?.topEndpoints; track ep) {
                        <tr class="hover:bg-slate-900/30 transition-all">
                          <td class="py-2.5 font-mono text-white font-semibold">
                            <span
                              class="px-1.5 py-0.5 rounded text-[10px] bg-brand-500/10 text-brand-400 mr-1.5"
                              >{{ ep.method }}</span
                            >
                            {{ ep.endpoint }}
                          </td>
                          <td class="py-2.5 text-slate-300">
                            <span
                              class="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300"
                              >{{ ep.category }}</span
                            >
                          </td>
                          <td class="py-2.5 text-center font-mono font-bold text-emerald-400">
                            {{ ep.callCount | appNumber }}
                          </td>
                          <td class="py-2.5 text-right font-mono text-slate-300">
                            {{ ep.avgLatencyMs | appNumber }} ms
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          }
        </div>
      </app-load-state>
      <app-load-state [of]="billingLoad" (retry)="loadBilling()">
        <app-dashboard-billing [dashboard]="dashboard()"></app-dashboard-billing>
      </app-load-state>
    </div>
  `,
})
export class DeveloperDashboardComponent implements OnInit {
  public authService = inject(AuthService);
  public i18n = inject(TranslationService);
  private gateway = inject(GatewayApiService);
  private reportService = inject(ReportService);
  private analyticsService = inject(AnalyticsService);

  public usage = signal<UsageSummary | null>(null);
  public dashboard = signal<DeveloperDashboard | null>(null);
  public analytics = signal<AnalyticsOverview | null>(null);
  protected readonly usageLoad = loader();
  protected readonly billingLoad = loader();
  protected readonly trafficLoad = loader();

  public gatewayBase = computed(
    () => `${this.gateway.gatewayOrigin}/gw/${this.authService.organization()?.slug ?? ''}`,
  );

  /** Share of 2xx / 4xx / 5xx over the last 24h, from the hourly series. */
  public statusBars = computed(() => {
    const series = this.analytics()?.timeSeries ?? [];
    const total = series.reduce((sum, p) => sum + p.totalRequests, 0);
    const pct = (n: number) => (total ? Number(((n / total) * 100).toFixed(1)) : 0);
    const client = series.reduce((sum, p) => sum + p.clientErrors, 0);
    const server = series.reduce((sum, p) => sum + p.serverErrors, 0);
    return [
      {
        label: 'dash.status_2xx',
        percent: pct(total - client - server),
        text: 'text-emerald-400',
        fill: 'bg-emerald-500',
      },
      {
        label: 'dash.status_4xx',
        percent: pct(client),
        text: 'text-amber-400',
        fill: 'bg-amber-500',
      },
      {
        label: 'dash.status_5xx',
        percent: pct(server),
        text: 'text-rose-400',
        fill: 'bg-rose-500',
      },
    ];
  });

  ngOnInit(): void {
    this.refreshStats();
  }

  refreshStats(): void {
    this.loadUsage();
    this.loadTraffic();
    this.loadBilling();
  }

  loadUsage(): void {
    this.usageLoad.run(this.gateway.usageSummary(), (data) => this.usage.set(data));
  }

  loadTraffic(): void {
    this.trafficLoad.run(this.analyticsService.getOverview(), (res) =>
      this.analytics.set(res.data),
    );
  }

  loadBilling(): void {
    this.billingLoad.run(this.reportService.getDeveloperDashboard(), (res) =>
      this.dashboard.set(res.data),
    );
  }
}
