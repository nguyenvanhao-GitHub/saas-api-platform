import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { PlanType, Quote } from '../../../core/models';
import { LocalizedNumberPipe, MoneyPipe } from '../../../core/pipes/localized-number.pipe';
import { BillingEngineService } from '../../../core/services/billing-engine.service';
import { TranslationService } from '../../../core/services/translation.service';
import { loader } from '../../../core/utils/loader';
import { tierLabel } from '../../../core/utils/tier-label';

@Component({
  selector: 'app-billing-calculator',
  standalone: true,
  imports: [CardTableDirective, FormsModule, LoadStateComponent, LocalizedNumberPipe, MoneyPipe],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">
          {{ i18n.t('calc.title') }}
        </h1>
        <p class="text-sm text-slate-400 mt-1">
          {{ i18n.t('calc.subtitle') }}
        </p>
      </div>

      <form
        (ngSubmit)="recalculate()"
        class="bg-slate-900/80 border border-slate-800 rounded-2xl p-5"
      >
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label class="block text-xs text-slate-400">
            {{ i18n.t('calc.plan') }}
            <select
              name="planType"
              [(ngModel)]="planType"
              (ngModelChange)="recalculate()"
              class="mt-1 w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            >
              <option value="FIXED">{{ i18n.t('plan.FIXED') }}</option>
              <option value="METERED">{{ i18n.t('plan.METERED') }}</option>
              <option value="TIERED">{{ i18n.t('calc.tiered_option') }}</option>
            </select>
          </label>
          <label class="block text-xs text-slate-400">
            {{ i18n.t('calc.base_price') }}
            <input
              type="number"
              name="basePrice"
              min="0"
              step="any"
              [(ngModel)]="basePriceUsd"
              (change)="recalculate()"
              class="mt-1 w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
          </label>
          <label class="block text-xs text-slate-400">
            {{ i18n.t('calc.calls') }}
            <input
              type="number"
              name="calls"
              min="0"
              step="1"
              [(ngModel)]="requestsUsed"
              (change)="recalculate()"
              class="mt-1 w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
          </label>
          <label class="block text-xs text-slate-400">
            {{ i18n.t('calc.coupon') }}
            <input
              type="text"
              name="coupon"
              maxlength="32"
              autocomplete="off"
              [(ngModel)]="couponCode"
              (change)="recalculate()"
              [placeholder]="i18n.t('calc.coupon_placeholder')"
              class="mt-1 w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white uppercase"
            />
          </label>
        </div>
        <button
          type="submit"
          class="mt-4 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold"
        >
          {{ i18n.t('calc.calculate') }}
        </button>
      </form>

      <app-load-state [of]="quoteLoad" (retry)="recalculate()">
        @if (quote(); as q) {
          <div class="space-y-4">
            @if (unusableCoupon(); as code) {
              <p
                role="status"
                class="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs"
              >
                {{ i18n.t('calc.coupon_unusable', { code }) }}
              </p>
            }
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
                <div class="text-xs text-slate-400">{{ i18n.t('calc.subtotal') }}</div>
                <div class="text-xl font-bold text-white mt-1">{{ q.subtotalUsd | appMoney }}</div>
              </div>
              <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
                <div class="text-xs text-slate-400">{{ i18n.t('calc.discount') }}</div>
                <div class="text-xl font-bold text-amber-400 mt-1">
                  {{ -q.discountUsd | appMoney }}
                </div>
              </div>
              <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
                <div class="text-xs text-slate-400">{{ i18n.t('calc.vat') }}</div>
                <div class="text-xl font-bold text-slate-200 mt-1">{{ q.vatUsd | appMoney }}</div>
              </div>
              <div class="bg-slate-900/80 border border-emerald-500/30 rounded-xl p-4">
                <div class="text-xs text-emerald-400">{{ i18n.t('calc.total') }}</div>
                <div class="text-xl font-bold text-emerald-300 mt-1">
                  {{ q.totalUsd | appMoney }}
                </div>
                <div class="text-[11px] text-slate-400">≈ {{ q.totalVnd | appMoney: 'VND' }}</div>
              </div>
            </div>
            <div
              appCardTable
              class="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-x-auto"
            >
              <table class="w-full text-left text-xs">
                <thead class="bg-slate-950 text-slate-400">
                  <tr>
                    <th class="px-4 py-3">{{ i18n.t('calc.th_tier') }}</th>
                    <th class="px-4 py-3">{{ i18n.t('calc.th_calls') }}</th>
                    <th class="px-4 py-3">{{ i18n.t('calc.th_unit') }}</th>
                    <th class="px-4 py-3 text-right">{{ i18n.t('calc.th_amount') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-800 text-slate-200">
                  @for (row of q.tierBreakdown; track row.code) {
                    <tr>
                      <td class="px-4 py-3 font-medium">{{ tierLabel(i18n, row) }}</td>
                      <td class="px-4 py-3 font-mono">{{ row.calls | appNumber }}</td>
                      <td class="px-4 py-3 font-mono">
                        {{ row.unitPriceUsd | appMoney: 'USD' : 4 }}
                      </td>
                      <td class="px-4 py-3 font-mono text-right">{{ row.amountUsd | appMoney }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }
      </app-load-state>
    </div>
  `,
})
export class BillingCalculatorComponent implements OnInit {
  protected readonly i18n = inject(TranslationService);
  private readonly billing = inject(BillingEngineService);
  protected readonly tierLabel = tierLabel;

  planType: PlanType = 'TIERED';
  basePriceUsd: number | null = 49;
  requestsUsed: number | null = 15000;
  couponCode = '';
  readonly quote = signal<Quote | null>(null);
  /** The code that was entered but gives no discount. */
  protected readonly unusableCoupon = signal('');
  protected readonly quoteLoad = loader();

  ngOnInit(): void {
    this.recalculate();
  }

  recalculate(): void {
    // Calls are whole; the fields can be empty or below zero while somebody types.
    this.requestsUsed = Math.max(0, Math.floor(this.requestsUsed ?? 0));
    this.basePriceUsd = Math.max(0, this.basePriceUsd ?? 0);
    const couponCode = this.couponCode.trim().toUpperCase();
    const quote$ = this.billing.calculateQuote({
      planType: this.planType,
      basePriceUsd: this.basePriceUsd,
      requestsUsed: this.requestsUsed,
      couponCode: couponCode || undefined,
    });
    this.quoteLoad.run(quote$, ({ data }) => {
      this.quote.set(data);
      this.unusableCoupon.set(data.appliedCouponCode ? '' : couponCode);
    });
  }
}
