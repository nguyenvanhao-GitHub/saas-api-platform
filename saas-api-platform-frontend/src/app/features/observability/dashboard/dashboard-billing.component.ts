import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DeveloperDashboard } from '../../../core/models';
import { LocalizedNumberPipe, MoneyPipe } from '../../../core/pipes/localized-number.pipe';
import { TranslationService } from '../../../core/services/translation.service';
import { invoiceBadge } from '../../billing/invoice-badge';

/** The plan in use and the latest invoices of the organization, on the dashboard. */
@Component({
  selector: 'app-dashboard-billing',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LocalizedNumberPipe, MoneyPipe, RouterLink],
  template: `
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="panel p-6 rounded-2xl space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="font-bold text-base text-ink">{{ i18n.t('dashboard.active_subs') }}</h2>
          <a
            routerLink="/marketplace"
            class="text-xs text-brand-700 hover:underline font-semibold"
            >{{ i18n.t('dashboard.explore_more') }}</a
          >
        </div>

        @for (sub of dashboard()?.activeSubscriptions; track sub.id) {
          <div class="p-4 rounded-xl bg-soft border border-line flex items-center justify-between">
            <div>
              <span class="text-xs font-mono font-bold text-brand-700 block">{{
                sub.product.code
              }}</span>
              <p class="text-sm font-semibold text-ink">{{ sub.product.name }}</p>
              <p class="text-xs text-muted">
                {{
                  i18n.t('products.req_per_min', { n: (sub.rateLimitPerMinute | appNumber) ?? '' })
                }}
                • {{ sub.basePrice | appMoney }}{{ i18n.t('market.per_month') }}
                @if (sub.couponCode) {
                  • {{ i18n.t('inv.line_discount', { code: sub.couponCode }) }}
                }
              </p>
            </div>
            <span
              class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200"
            >
              {{ i18n.t('plan_status.ACTIVE') }}
            </span>
          </div>
        } @empty {
          <div class="text-center py-8 text-muted text-xs">
            {{ i18n.t('dashboard.no_subs') }}
          </div>
        }
      </div>

      <div class="panel p-6 rounded-2xl space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="font-bold text-base text-ink">
            {{ i18n.t('dashboard.recent_invoices') }}
          </h2>
          <a routerLink="/invoices" class="text-xs text-brand-700 hover:underline font-semibold">{{
            i18n.t('dashboard.all_invoices')
          }}</a>
        </div>

        @for (inv of dashboard()?.recentInvoices; track inv.id) {
          <div class="p-4 rounded-xl bg-soft border border-line flex items-center justify-between">
            <div>
              <span class="text-xs font-mono font-bold text-ink block">{{
                inv.invoiceNumber
              }}</span>
              <p class="text-xs text-muted">
                {{ i18n.t('admin.th_period') }}: {{ inv.periodStart?.slice(0, 7) ?? '—' }}
              </p>
            </div>
            <div class="text-right space-y-1.5">
              <span class="text-sm font-bold text-ink block">{{ inv.amount | appMoney }}</span>
              <span class="text-[11px]" [class]="badge(inv.status)">
                {{ i18n.t('invoice_status.' + inv.status) }}
              </span>
            </div>
          </div>
        } @empty {
          <div class="text-center py-8 text-muted text-xs">
            {{ i18n.t('dashboard.no_invoices') }}
          </div>
        }
      </div>
    </div>
  `,
})
export class DashboardBillingComponent {
  protected readonly i18n = inject(TranslationService);
  readonly dashboard = input<DeveloperDashboard | null>(null);
  protected readonly badge = invoiceBadge;
}
