import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { DailyUsage, InvoiceEstimate } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { LocalizedNumberPipe, MoneyPipe } from '../../../core/pipes/localized-number.pipe';
import { InvoiceService } from '../../../core/services/invoice.service';
import { TranslationService } from '../../../core/services/translation.service';
import { loader } from '../../../core/utils/loader';
import { InvoiceLinesComponent } from '../invoice-lines.component';

/** What the running month costs so far, before it becomes an invoice. */
@Component({
  selector: 'app-this-month',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  imports: [
    CardTableDirective,
    DialogComponent,
    InvoiceLinesComponent,
    LoadStateComponent,
    LocalizedDatePipe,
    LocalizedNumberPipe,
    MoneyPipe,
  ],
  template: `
    <app-load-state [of]="estimateLoad" (retry)="load()">
      @if (estimate(); as month) {
        <section
          class="glass-panel p-5 rounded-2xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div>
            <h2 class="text-sm font-bold text-white">
              {{ i18n.t('inv.this_month', { month: month.periodStart.slice(0, 7) }) }}
            </h2>
            <p data-testid="this-month" class="text-2xl font-bold text-white mt-1">
              {{ month.amountUsd | appMoney }}
              <span class="text-xs font-normal text-slate-400">
                ≈ {{ month.amountVnd | appMoney: 'VND' }} ·
                {{
                  i18n.t('inv.this_month_calls', { n: (month.billableRequests | appNumber) ?? '' })
                }}
              </span>
            </p>
            <p class="text-xs text-slate-400 mt-1">{{ i18n.t('inv.this_month_hint') }}</p>
          </div>
          <div class="flex gap-2 shrink-0">
            @if (month.items.length) {
              <button type="button" (click)="open.set('lines')" class="btn-quiet">
                {{ i18n.t('inv.details') }}
              </button>
            }
            <button type="button" (click)="showDays()" class="btn-quiet">
              {{ i18n.t('inv.by_day') }}
            </button>
          </div>
        </section>

        @if (open() === 'lines') {
          <app-dialog
            [heading]="i18n.t('inv.this_month', { month: month.periodStart.slice(0, 7) })"
            (closed)="open.set(null)"
          >
            <app-invoice-lines
              [lines]="month.items"
              [vat]="month.vat"
              [total]="month.amountUsd"
              [totalVnd]="month.amountVnd"
            />
          </app-dialog>
        }
      }
    </app-load-state>

    @if (open() === 'days') {
      <app-dialog [heading]="i18n.t('inv.by_day')" width="42rem" (closed)="open.set(null)">
        <p class="text-xs text-slate-400">{{ i18n.t('inv.by_day_hint') }}</p>
        <app-load-state [of]="daysLoad" (retry)="showDays()">
          <div appCardTable class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead class="text-slate-400 border-b border-slate-800">
                <tr>
                  <th class="py-2 pr-4">{{ i18n.t('inv.th_day') }}</th>
                  <th class="py-2 pr-4 text-right">{{ i18n.t('inv.th_delivered') }}</th>
                  <th class="py-2 pr-4 text-right">{{ i18n.t('inv.th_cached') }}</th>
                  <th class="py-2 pr-4 text-right">{{ i18n.t('inv.th_pending') }}</th>
                  <th class="py-2 text-right">{{ i18n.t('inv.th_aborted') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60 font-mono text-slate-200">
                @for (day of days(); track day.day) {
                  <tr>
                    <td class="py-2 pr-4 font-sans">
                      {{ day.day | appDate: 'mediumDate' }}
                    </td>
                    <td class="py-2 pr-4 text-right">{{ day.delivered | appNumber }}</td>
                    <td class="py-2 pr-4 text-right">{{ day.cached | appNumber }}</td>
                    <td class="py-2 pr-4 text-right">{{ day.pending | appNumber }}</td>
                    <td class="py-2 text-right">{{ day.aborted | appNumber }}</td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="5" class="py-8 text-center font-sans text-slate-400">
                      {{ i18n.t('inv.by_day_empty') }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </app-load-state>
      </app-dialog>
    }
  `,
})
export class ThisMonthComponent implements OnInit {
  protected readonly i18n = inject(TranslationService);
  private readonly invoices = inject(InvoiceService);

  protected readonly estimate = signal<InvoiceEstimate | null>(null);
  protected readonly days = signal<DailyUsage[]>([]);
  protected readonly open = signal<'lines' | 'days' | null>(null);
  protected readonly estimateLoad = loader();
  protected readonly daysLoad = loader();

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.estimateLoad.run(this.invoices.estimate(), ({ data }) => this.estimate.set(data));
  }

  protected showDays(): void {
    this.open.set('days');
    this.daysLoad.run(this.invoices.dailyUsage(), ({ data }) => this.days.set(data));
  }
}
