import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DeveloperDashboard } from '../../../core/models';
import { TranslationService } from '../../../core/services/translation.service';

/** Active subscriptions and the latest invoices of the organization, on the dashboard. */
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';

@Component({
  selector: 'app-dashboard-billing',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, LocalizedDatePipe],
  template: `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Active Subscriptions -->
      <div class="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-base text-white">{{ i18n.t('dashboard.active_subs') }}</h3>
          <a
            routerLink="/marketplace"
            class="text-xs text-brand-400 hover:underline font-semibold"
            >{{ i18n.t('dashboard.explore_more') }}</a
          >
        </div>

        @if (dashboard()?.activeSubscriptions?.length === 0) {
          <div class="text-center py-8 text-slate-400 text-xs">
            {{ i18n.t('dashboard.no_subs') }}
          </div>
        }

        @for (sub of dashboard()?.activeSubscriptions; track sub) {
          <div
            class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between"
          >
            <div>
              <span class="text-xs font-mono font-bold text-brand-400 block">{{
                sub.product.code
              }}</span>
              <p class="text-sm font-semibold text-white">{{ sub.product.name }}</p>
              <p class="text-xs text-slate-400">
                {{ i18n.t('products.req_per_min', { n: sub.product.rateLimitPerMinute }) }} •
                {{ sub.product.basePrice | currency: 'USD' }}
              </p>
            </div>
            <span
              class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
            >
              {{ i18n.t('plan_status.ACTIVE') }}
            </span>
          </div>
        }
      </div>

      <!-- Recent Invoices -->
      <div class="glass-panel p-6 rounded-2xl border border-slate-800 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-bold text-base text-white">
            {{ i18n.t('dashboard.recent_invoices') }}
          </h3>
          <a routerLink="/invoices" class="text-xs text-brand-400 hover:underline font-semibold">{{
            i18n.t('dashboard.explore_more')
          }}</a>
        </div>

        @if (dashboard()?.recentInvoices?.length === 0) {
          <div class="text-center py-8 text-slate-400 text-xs">
            {{ i18n.t('dashboard.no_invoices') }}
          </div>
        }

        @for (inv of dashboard()?.recentInvoices; track inv) {
          <div
            class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between"
          >
            <div>
              <span class="text-xs font-mono font-bold text-white block">{{
                inv.invoiceNumber
              }}</span>
              <p class="text-xs text-slate-400">{{ inv.createdAt | appDate: 'short' }}</p>
            </div>
            <div class="text-right">
              <span class="text-sm font-bold text-white block">{{
                inv.amount | currency: 'USD'
              }}</span>
              <span
                [class]="inv.status === 'PAID' ? 'text-emerald-400' : 'text-amber-400'"
                class="text-[11px] font-semibold"
              >
                {{ i18n.t('invoice_status.' + inv.status) }}
              </span>
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class DashboardBillingComponent {
  readonly i18n = inject(TranslationService);
  readonly dashboard = input<DeveloperDashboard | null>(null);
}
