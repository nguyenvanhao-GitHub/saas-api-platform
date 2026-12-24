import { Component, OnInit, inject, signal } from '@angular/core';
import { ReportService } from '../../../core/services/report.service';
import { AdminDashboard } from '../../../core/models';
import { LocalizedNumberPipe, MoneyPipe } from '../../../core/pipes/localized-number.pipe';
import { TranslationService } from '../../../core/services/translation.service';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { loader } from '../../../core/utils/loader';
import { IconComponent } from '../../../core/components/icon.component';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [IconComponent, LoadStateComponent, LocalizedNumberPipe, MoneyPipe],
  template: `
    <div class="space-y-8">
      <div>
        <h1 class="text-2xl font-extrabold text-ink tracking-tight">
          {{ i18n.t('admin_dash.title') }}
        </h1>
        <p class="text-sm text-muted mt-1">
          {{ i18n.t('admin_dash.subtitle') }}
        </p>
      </div>

      <app-load-state [of]="reportLoad" (retry)="load()">
        <div class="space-y-8">
          <!-- Key Metrics Overview Grid -->
          <div class="grid grid-cols-1 md:grid-cols-4 gap-5">
            <!-- Total Revenue -->
            <div class="panel p-5 rounded-2xl">
              <div class="flex items-center justify-between mb-3">
                <span class="text-xs text-muted font-semibold uppercase tracking-wider">{{
                  i18n.t('admin_dash.revenue')
                }}</span>
                <div
                  class="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center"
                >
                  <app-icon name="card" class="w-4 h-4" />
                </div>
              </div>
              <div class="text-3xl font-extrabold text-emerald-700">
                {{ data()?.totalRevenue ?? 0 | appMoney }}
              </div>
              <p class="text-[11px] text-muted mt-1">{{ i18n.t('admin_dash.revenue_hint') }}</p>
            </div>

            <!-- Total Users -->
            <div class="panel p-5 rounded-2xl">
              <div class="flex items-center justify-between mb-3">
                <span class="text-xs text-muted font-semibold uppercase tracking-wider">{{
                  i18n.t('admin_dash.users')
                }}</span>
                <div
                  class="w-8 h-8 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center"
                >
                  <app-icon name="users" class="w-4 h-4" />
                </div>
              </div>
              <div class="text-3xl font-extrabold text-ink">
                {{ data()?.totalUsers ?? 0 | appNumber }}
              </div>
              <p class="text-[11px] text-muted mt-1">{{ i18n.t('admin_dash.users_hint') }}</p>
            </div>

            <!-- Active Subscriptions -->
            <div class="panel p-5 rounded-2xl">
              <div class="flex items-center justify-between mb-3">
                <span class="text-xs text-muted font-semibold uppercase tracking-wider">{{
                  i18n.t('admin_dash.active_subs')
                }}</span>
                <div
                  class="w-8 h-8 rounded-lg bg-violet-50 text-violet-700 flex items-center justify-center"
                >
                  <app-icon name="cube" class="w-4 h-4" />
                </div>
              </div>
              <div class="text-3xl font-extrabold text-ink">
                {{ data()?.totalActiveSubscriptions ?? 0 | appNumber }}
              </div>
              <p class="text-[11px] text-muted mt-1">
                {{ i18n.t('admin_dash.active_subs_hint') }}
              </p>
            </div>

            <!-- API Requests Processed -->
            <div class="panel p-5 rounded-2xl">
              <div class="flex items-center justify-between mb-3">
                <span class="text-xs text-muted font-semibold uppercase tracking-wider">{{
                  i18n.t('admin_dash.requests')
                }}</span>
                <div
                  class="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center"
                >
                  <app-icon name="bolt" class="w-4 h-4" />
                </div>
              </div>
              <div class="text-3xl font-extrabold text-amber-700">
                {{ data()?.totalApiRequestsProcessed ?? 0 | appNumber }}
              </div>
              <p class="text-[11px] text-muted mt-1">
                {{ i18n.t('admin_dash.requests_hint') }}
              </p>
            </div>
          </div>

          <!-- Plan Type Breakdown Section -->
          <div class="panel p-6 rounded-2xl space-y-4">
            <h3 class="text-base font-bold text-ink">{{ i18n.t('admin_dash.breakdown') }}</h3>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
              @for (plan of planTypes; track plan.key) {
                <div
                  class="p-4 rounded-xl bg-soft border border-line flex items-center justify-between"
                >
                  <div>
                    <span class="text-xs text-muted font-semibold block">{{
                      i18n.t(plan.label)
                    }}</span>
                    <span class="text-2xl font-bold text-ink">{{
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
