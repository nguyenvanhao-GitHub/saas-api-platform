import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  BillingEngineService,
  BillingQuoteResult,
} from '../../../core/services/billing-engine.service';
import { TranslationService } from '../../../core/services/translation.service';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { loader } from '../../../core/utils/loader';

/** The quote names its price steps in English; these are the ones it can contain. */
const TIERS: Record<string, string> = {
  'Fixed Subscription Allowance': 'calc.tier_fixed',
  'Included Free Quota (0 - 1,000)': 'calc.tier_free',
  'Standard Metered (> 1,000)': 'calc.tier_metered',
  'Tier 1 (0 - 1,000)': 'calc.tier_free',
  'Tier 2 (1,001 - 10,000)': 'calc.tier_2',
  'Tier 3 (10,001+)': 'calc.tier_3',
};

@Component({
  selector: 'app-billing-calculator',
  standalone: true,
  imports: [CardTableDirective, CommonModule, FormsModule, LoadStateComponent],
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

      <div class="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label class="block text-xs text-slate-400">
            {{ i18n.t('calc.plan') }}
            <select
              [(ngModel)]="planType"
              (change)="recalculate()"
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
              min="0"
              [(ngModel)]="basePriceUsd"
              (input)="recalculate()"
              class="mt-1 w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
          </label>
          <label class="block text-xs text-slate-400">
            {{ i18n.t('calc.calls') }}
            <input
              type="number"
              min="0"
              step="1000"
              [(ngModel)]="requestsUsed"
              (input)="recalculate()"
              class="mt-1 w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
          </label>
          <label class="block text-xs text-slate-400">
            {{ i18n.t('calc.coupon') }}
            <input
              type="text"
              [(ngModel)]="couponCode"
              (change)="recalculate()"
              [placeholder]="i18n.t('calc.coupon_placeholder')"
              class="mt-1 w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white uppercase"
            />
          </label>
        </div>
        <button
          (click)="recalculate()"
          class="mt-4 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold"
        >
          {{ i18n.t('calc.calculate') }}
        </button>
      </div>

      <app-load-state [of]="quoteLoad" (retry)="recalculate()">
        @if (quote(); as q) {
          <div class="space-y-4">
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
                <div class="text-xs text-slate-400">{{ i18n.t('calc.subtotal') }}</div>
                <div class="text-xl font-bold text-white mt-1">
                  \${{ q.subtotalUsd | number: '1.2-2' }}
                </div>
              </div>
              <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
                <div class="text-xs text-slate-400">{{ i18n.t('calc.discount') }}</div>
                <div class="text-xl font-bold text-amber-400 mt-1">
                  -\${{ q.discountUsd | number: '1.2-2' }}
                </div>
              </div>
              <div class="bg-slate-900/80 border border-slate-800 rounded-xl p-4">
                <div class="text-xs text-slate-400">{{ i18n.t('calc.vat') }}</div>
                <div class="text-xl font-bold text-slate-200 mt-1">
                  +\${{ q.vatUsd | number: '1.2-2' }}
                </div>
              </div>
              <div class="bg-slate-900/80 border border-emerald-500/30 rounded-xl p-4">
                <div class="text-xs text-emerald-400">{{ i18n.t('calc.total') }}</div>
                <div class="text-xl font-bold text-emerald-300 mt-1">
                  \${{ q.totalUsd | number: '1.2-2' }}
                </div>
                <div class="text-[11px] text-slate-400">
                  {{ i18n.t('calc.total_vnd', { amount: (q.totalVnd | number) ?? '' }) }}
                </div>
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
                  @for (row of q.tierBreakdown; track row.tier) {
                    <tr>
                      <td class="px-4 py-3 font-medium">{{ tierLabel(row.tier) }}</td>
                      <td class="px-4 py-3 font-mono">{{ row.calls | number }}</td>
                      <td class="px-4 py-3 font-mono">\${{ row.unitPriceUsd }}</td>
                      <td class="px-4 py-3 font-mono text-right">
                        \${{ row.amountUsd | number: '1.2-2' }}
                      </td>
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
  private billing = inject(BillingEngineService);

  planType: 'FIXED' | 'METERED' | 'TIERED' = 'TIERED';
  basePriceUsd = 49;
  requestsUsed = 15000;
  couponCode = '';
  quote = signal<BillingQuoteResult | null>(null);
  protected readonly quoteLoad = loader();

  ngOnInit() {
    this.recalculate();
  }

  recalculate() {
    const quote$ = this.billing.calculateQuote({
      planType: this.planType,
      basePriceUsd: Number(this.basePriceUsd) || 0,
      requestsUsed: Number(this.requestsUsed) || 0,
      couponCode: this.couponCode.trim() || undefined,
    });
    this.quoteLoad.run(quote$, (res) => this.quote.set(res.data));
  }

  tierLabel(tier: string): string {
    return TIERS[tier] ? this.i18n.t(TIERS[tier]) : tier;
  }
}
