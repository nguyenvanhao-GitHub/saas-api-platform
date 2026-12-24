import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { InvoiceLine } from '../../core/models';
import { LocalizedDatePipe } from '../../core/pipes/localized-date.pipe';
import { localMoney, localNumber, MoneyPipe } from '../../core/pipes/localized-number.pipe';
import { TranslationService } from '../../core/services/translation.service';
import { tierLabel } from '../../core/utils/tier-label';

interface Row {
  text: string;
  amount: number;
}

/** What makes up the amount of a month: each plan with its price, its calls and its coupon. */
@Component({
  selector: 'app-invoice-lines',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  imports: [LocalizedDatePipe, MoneyPipe],
  template: `
    <div class="space-y-3 text-xs text-slate-300">
      @for (line of lines(); track line.subscriptionId) {
        <section class="rounded-xl bg-slate-900/60 border border-slate-800 p-4 space-y-2">
          <div class="flex flex-wrap justify-between gap-x-4 gap-y-1">
            <h3 class="font-semibold text-white">
              {{ line.product || i18n.t('plan.' + line.planType) }}
            </h3>
            @if (line.from && line.to) {
              <span class="text-slate-400">
                {{ line.from | appDate: 'mediumDate' : 'UTC' }} –
                {{ lastMoment(line.to) | appDate: 'mediumDate' : 'UTC' }}
              </span>
            }
          </div>
          @for (row of rows(line); track row.text) {
            <div class="flex justify-between gap-4">
              <span>{{ row.text }}</span>
              <span class="font-mono text-slate-200">{{ row.amount | appMoney }}</span>
            </div>
          }
        </section>
      }
      <div class="px-4 space-y-2">
        <div class="flex justify-between gap-4">
          <span>{{ i18n.t('inv.line_vat', { percent: vatPercent() }) }}</span>
          <span class="font-mono text-slate-200">{{ vatAmount() | appMoney }}</span>
        </div>
        <div class="flex justify-between gap-4 text-sm font-bold text-white">
          <span>{{ i18n.t('inv.line_total') }}</span>
          <span class="text-right font-mono">
            {{ total() | appMoney }}
            @if (totalVnd() !== null) {
              <span class="block text-xs font-normal text-slate-400">
                {{ totalVnd() | appMoney: 'VND' }}
              </span>
            }
          </span>
        </div>
      </div>
    </div>
  `,
})
export class InvoiceLinesComponent {
  protected readonly i18n = inject(TranslationService);

  readonly lines = input.required<InvoiceLine[]>();
  /** Tax rate, for example 0.1. */
  readonly vat = input.required<number>();
  /** In USD, tax included. */
  readonly total = input.required<number>();
  readonly totalVnd = input<number | null>(null);

  protected readonly vatPercent = computed(() => Math.round(this.vat() * 100));
  protected readonly vatAmount = computed(() => this.total() - this.total() / (1 + this.vat()));

  /** A plan is held up to `to`, not including it: 1 January means until the end of 31 December. */
  protected lastMoment(to: string): Date {
    return new Date(new Date(to).getTime() - 1);
  }

  protected rows(line: InvoiceLine): Row[] {
    const lang = this.i18n.currentLang();
    const number = (value: number) => localNumber(value, lang);
    const calls = line.tiers.reduce((sum, tier) => sum + tier.amountUsd, 0);
    const share = line.share ?? 1;
    const rows: Row[] = [
      {
        text:
          share < 1
            ? this.i18n.t('inv.line_share', { percent: number(share * 100) })
            : this.i18n.t('inv.line_base'),
        amount: line.subtotal - calls,
      },
    ];
    for (const tier of line.tiers) {
      if (!tier.calls) continue;
      rows.push({
        text: this.i18n.t('inv.line_calls', {
          tier: tierLabel(this.i18n, tier),
          n: number(tier.calls),
          price: localMoney(tier.unitPriceUsd, lang, 'USD', 4),
        }),
        amount: tier.amountUsd,
      });
    }
    if (line.discount) {
      rows.push({
        text: this.i18n.t('inv.line_discount', { code: line.couponCode ?? '' }),
        amount: -line.discount,
      });
    }
    return rows;
  }
}
