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
import { HintComponent } from '../../../core/components/hint.component';

@Component({
  selector: 'app-billing-calculator',
  standalone: true,
  imports: [
    HintComponent,
    CardTableDirective,
    FormsModule,
    LoadStateComponent,
    LocalizedNumberPipe,
    MoneyPipe,
  ],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-extrabold text-ink tracking-tight">
          {{ i18n.t('calc.title') }}
        </h1>
        <p class="text-sm text-muted mt-1">
          {{ i18n.t('calc.subtitle') }}
          <app-hint [text]="i18n.t('calc.more')" />
        </p>
      </div>

      <form (ngSubmit)="recalculate()" class="panel rounded-2xl p-5">
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label class="block text-xs text-muted">
            {{ i18n.t('calc.plan') }}
            <select
              name="planType"
              [(ngModel)]="planType"
              (ngModelChange)="recalculate()"
              class="field mt-1"
            >
              <option value="FIXED">{{ i18n.t('plan.FIXED') }}</option>
              <option value="METERED">{{ i18n.t('plan.METERED') }}</option>
              <option value="TIERED">{{ i18n.t('calc.tiered_option') }}</option>
            </select>
          </label>
          <label class="block text-xs text-muted">
            {{ i18n.t('calc.base_price') }}
            <input
              type="number"
              name="basePrice"
              min="0"
              step="any"
              [(ngModel)]="basePriceUsd"
              (change)="recalculate()"
              class="field mt-1"
            />
          </label>
          <label class="block text-xs text-muted">
            {{ i18n.t('calc.calls') }}
            <input
              type="number"
              name="calls"
              min="0"
              step="1"
              [(ngModel)]="requestsUsed"
              (change)="recalculate()"
              class="field mt-1"
            />
          </label>
          <label class="block text-xs text-muted">
            {{ i18n.t('calc.coupon') }}
            <input
              type="text"
              name="coupon"
              maxlength="32"
              autocomplete="off"
              [(ngModel)]="couponCode"
              (change)="recalculate()"
              [placeholder]="i18n.t('calc.coupon_placeholder')"
              class="field mt-1 uppercase"
            />
          </label>
        </div>
        <button type="submit" class="btn-main mt-4">
          {{ i18n.t('calc.calculate') }}
        </button>
      </form>

      <app-load-state [of]="quoteLoad" (retry)="recalculate()">
        @if (quote(); as q) {
          <div class="space-y-4">
            @if (unusableCoupon(); as code) {
              <p
                role="status"
                class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-xs"
              >
                {{ i18n.t('calc.coupon_unusable', { code }) }}
              </p>
            }
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div class="panel rounded-xl p-4">
                <div class="text-xs text-muted">{{ i18n.t('calc.subtotal') }}</div>
                <div class="text-xl font-bold text-ink mt-1">{{ q.subtotalUsd | appMoney }}</div>
              </div>
              <div class="panel rounded-xl p-4">
                <div class="text-xs text-muted">{{ i18n.t('calc.discount') }}</div>
                <div class="text-xl font-bold text-amber-700 mt-1">
                  {{ -q.discountUsd | appMoney }}
                </div>
              </div>
              <div class="panel rounded-xl p-4">
                <div class="text-xs text-muted">{{ i18n.t('calc.vat') }}</div>
                <div class="text-xl font-bold text-ink mt-1">{{ q.vatUsd | appMoney }}</div>
              </div>
              <div class="panel !border-emerald-200 rounded-xl p-4">
                <div class="text-xs text-emerald-700">{{ i18n.t('calc.total') }}</div>
                <div class="text-xl font-bold text-emerald-700 mt-1">
                  {{ q.totalUsd | appMoney }}
                </div>
                <div class="text-[11px] text-muted">≈ {{ q.totalVnd | appMoney: 'VND' }}</div>
              </div>
            </div>
            <div appCardTable class="panel rounded-2xl overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead class="bg-soft text-muted">
                  <tr>
                    <th class="px-4 py-3">{{ i18n.t('calc.th_tier') }}</th>
                    <th class="px-4 py-3">{{ i18n.t('calc.th_calls') }}</th>
                    <th class="px-4 py-3">{{ i18n.t('calc.th_unit') }}</th>
                    <th class="px-4 py-3 text-right">{{ i18n.t('calc.th_amount') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-line text-ink">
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
