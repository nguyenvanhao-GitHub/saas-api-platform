import { Component, OnInit, inject, signal } from '@angular/core';
import { ReportService } from '../../../core/services/report.service';
import { AdminDashboard } from '../../../core/models';
import { LocalizedNumberPipe, MoneyPipe } from '../../../core/pipes/localized-number.pipe';
import { TranslationService } from '../../../core/services/translation.service';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { loader } from '../../../core/utils/loader';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [LoadStateComponent, LocalizedNumberPipe, MoneyPipe],
  template: `
    <div class="space-y-8">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">
          {{ i18n.t('admin_dash.title') }}
        </h1>
        <p class="text-sm text-slate-400 mt-1">
          {{ i18n.t('admin_dash.subtitle') }}
        </p>
      </div>

      <app-load-state [of]="reportLoad" (retry)="load()">
        <div class="space-y-8">
          <!-- Key Metrics Overview Grid -->
          <div class="grid grid-cols-1 md:grid-cols-4 gap-5">
            <!-- Total Revenue -->
            <div class="glass-card p-5 rounded-2xl border border-slate-800">
              <div class="flex items-center justify-between mb-3">
                <span class="text-xs text-slate-400 font-semibold uppercase tracking-wider">{{
                  i18n.t('admin_dash.revenue')
                }}</span>
                <div
                  class="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center"
                >
                  💰
                </div>
              </div>
              <div class="text-3xl font-extrabold text-emerald-400">
                {{ data()?.totalRevenue ?? 0 | appMoney }}
              </div>
              <p class="text-[11px] text-slate-400 mt-1">{{ i18n.t('admin_dash.revenue_hint') }}</p>
            </div>

            <!-- Total Users -->
            <div class="glass-card p-5 rounded-2xl border border-slate-800">
              <div class="flex items-center justify-between mb-3">
                <span class="text-xs text-slate-400 font-semibold uppercase tracking-wider">{{
                  i18n.t('admin_dash.users')
                }}</span>
                <div
                  class="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-400 flex items-center justify-center"
                >
                  👥
                </div>
              </div>
              <div class="text-3xl font-extrabold text-white">
                {{ data()?.totalUsers ?? 0 | appNumber }}
              </div>
              <p class="text-[11px] text-slate-400 mt-1">{{ i18n.t('admin_dash.users_hint') }}</p>
            </div>

            <!-- Active Subscriptions -->
            <div class="glass-card p-5 rounded-2xl border border-slate-800">
              <div class="flex items-center justify-between mb-3">
                <span class="text-xs text-slate-400 font-semibold uppercase tracking-wider">{{
                  i18n.t('admin_dash.active_subs')
                }}</span>
                <div
                  class="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center"
                >
                  📦
                </div>
              </div>
              <div class="text-3xl font-extrabold text-white">
                {{ data()?.totalActiveSubscriptions ?? 0 | appNumber }}
              </div>
              <p class="text-[11px] text-slate-400 mt-1">
                {{ i18n.t('admin_dash.active_subs_hint') }}
              </p>
            </div>

            <!-- API Requests Processed -->
            <div class="glass-card p-5 rounded-2xl border border-slate-800">
              <div class="flex items-center justify-between mb-3">
                <span class="text-xs text-slate-400 font-semibold uppercase tracking-wider">{{
                  i18n.t('admin_dash.requests')
                }}</span>
                <div
                  class="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center"
                >
                  ⚡
                </div>
              </div>
              <div class="text-3xl font-extrabold text-amber-400">
                {{ data()?.totalApiRequestsProcessed ?? 0 | appNumber }}
              </div>
              <p class="text-[11px] text-slate-400 mt-1">
                {{ i18n.t('admin_dash.requests_hint') }}
              </p>
            </div>
          </div>

          <!-- Plan Type Breakdown Section -->
          <div class="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
            <h3 class="text-base font-bold text-white">{{ i18n.t('admin_dash.breakdown') }}</h3>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              @for (plan of planTypes; track plan.key) {
                <div
                  class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between"
                >
                  <div>
                    <span class="text-xs text-slate-400 font-semibold block">{{
                      i18n.t(plan.label)
                    }}</span>
                    <span class="text-2xl font-bold text-white">{{
                      data()?.subscriptionsByPlanType?.[plan.key] ?? 0 | appNumber
                    }}</span>
                  </div>
                </div>
              }
            </div>
          </div>
        </div>
      </app-load-state>
    </div>
  `,
})
export class AdminDashboardComponent implements OnInit {
  protected readonly i18n = inject(TranslationService);
  private reportService = inject(ReportService);

  public data = signal<AdminDashboard | null>(null);
  protected readonly reportLoad = loader();
  public readonly planTypes = [
    { key: 'FIXED', label: 'admin_dash.plan_fixed' },
    { key: 'METERED', label: 'admin_dash.plan_metered' },
    { key: 'TIERED', label: 'admin_dash.plan_tiered' },
  ];

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.reportLoad.run(this.reportService.getAdminDashboard(), (res) => this.data.set(res.data));
  }
}
