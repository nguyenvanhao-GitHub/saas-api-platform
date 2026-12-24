import { Component, inject, OnInit, signal } from '@angular/core';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { PaginationComponent } from '../../../core/components/pagination.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { BillingOptions, Invoice, VietQrResponse } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { MoneyPipe } from '../../../core/pipes/localized-number.pipe';
import { AuthService } from '../../../core/services/auth.service';
import { InvoiceService } from '../../../core/services/invoice.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { Action } from '../../../core/utils/action';
import { loader } from '../../../core/utils/loader';
import { saveFile } from '../../../core/utils/save-file';
import { InvoiceLinesComponent } from '../invoice-lines.component';
import { invoiceBadge } from '../invoice-badge';
import { ThisMonthComponent } from './this-month.component';

@Component({
  selector: 'app-invoices',
  standalone: true,
  imports: [
    CardTableDirective,
    DialogComponent,
    InvoiceLinesComponent,
    LoadStateComponent,
    LocalizedDatePipe,
    MoneyPipe,
    PaginationComponent,
    ThisMonthComponent,
  ],
  template: `
    <div class="space-y-8">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">{{ i18n.t('inv.title') }}</h1>
          <p class="text-sm text-slate-400 mt-1">{{ i18n.t('inv.subtitle') }}</p>
        </div>

        <div class="flex items-center gap-3">
          <button
            type="button"
            (click)="exportCsv()"
            [disabled]="exporting.busy()"
            class="disabled:opacity-50 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 shadow-md transition-all"
          >
            {{ i18n.t('inv.export_csv') }}
          </button>
          @if (options()?.canIssue && !options()?.automatic && auth.can('billing:manage')) {
            <button
              type="button"
              (click)="generateInvoiceNow()"
              [disabled]="saving.busy()"
              class="disabled:opacity-50 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20 transition-all"
            >
              {{ i18n.t('inv.auto_btn') }}
            </button>
          }
        </div>
      </div>

      <app-this-month />

      <div class="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
        <app-load-state [of]="invoicesLoad" (retry)="loadInvoices()">
          <div appCardTable class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="bg-slate-900/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold"
              >
                <tr>
                  <th class="py-3.5 px-6">{{ i18n.t('inv.th_number') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('admin.th_period') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('inv.th_date') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('inv.th_amount') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('inv.th_status') }}</th>
                  <th class="py-3.5 px-6 text-right">{{ i18n.t('inv.th_actions') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60">
                @for (inv of invoices(); track inv.id) {
                  <tr class="hover:bg-slate-900/40 transition-all">
                    <td class="py-4 px-6 font-mono font-bold text-white">
                      {{ inv.invoiceNumber }}
                    </td>
                    <td class="py-4 px-6 font-mono text-slate-300">
                      {{ inv.periodStart?.slice(0, 7) ?? '—' }}
                    </td>
                    <td class="py-4 px-6 text-slate-400">
                      {{ inv.createdAt | appDate: 'mediumDate' }}
                    </td>
                    <td class="py-4 px-6 font-bold text-white text-sm">
                      {{ inv.amount | appMoney }}
                    </td>
                    <td class="py-4 px-6">
                      <span [class]="badge(inv.status)">
                        {{ i18n.t('invoice_status.' + inv.status) }}
                      </span>
                    </td>
                    <td class="py-4 px-6">
                      <div class="flex flex-wrap justify-end gap-2">
                        @if (
                          options()?.enabled &&
                          inv.status === 'PENDING' &&
                          auth.can('billing:manage')
                        ) {
                          <button
                            type="button"
                            (click)="pay(inv)"
                            [disabled]="saving.busy()"
                            class="disabled:opacity-50 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-semibold border border-emerald-500/20 transition-all"
                          >
                            {{ i18n.t(options()?.sandbox ? 'inv.pay_vietqr' : 'inv.pay') }}
                          </button>
                        }
                        @if (inv.breakdown || inv.cancelReason) {
                          <button type="button" (click)="detail.set(inv)" class="btn-quiet">
                            {{ i18n.t('inv.details') }}
                          </button>
                        }
                        <button
                          type="button"
                          (click)="downloadPdf(inv)"
                          [disabled]="downloading.busy()"
                          class="btn-quiet"
                        >
                          {{ i18n.t('inv.pdf_btn') }}
                        </button>
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="6" class="text-center py-10 text-slate-400">
                      {{ i18n.t('dashboard.no_invoices') }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <app-pagination
            [currentPage]="page()"
            [pageSize]="pageSize()"
            [totalElements]="total()"
            [totalPages]="totalPages()"
            (pageChange)="onPageChange($event)"
            (pageSizeChange)="onPageSizeChange($event)"
          />
        </app-load-state>
      </div>

      @if (detail(); as inv) {
        <app-dialog
          [heading]="i18n.t('inv.details_title', { number: inv.invoiceNumber })"
          (closed)="detail.set(null)"
        >
          @if (inv.cancelReason) {
            <p class="text-xs text-amber-200">
              {{ i18n.t('inv.cancelled_because', { reason: inv.cancelReason }) }}
            </p>
          }
          @if (inv.breakdown; as breakdown) {
            <app-invoice-lines
              [lines]="breakdown.items"
              [vat]="breakdown.vat"
              [total]="inv.amount"
              [totalVnd]="inv.amountVnd"
            />
          }
        </app-dialog>
      }

      @if (transfer(); as due) {
        <app-dialog
          [heading]="i18n.t(due.sandbox ? 'inv.vietqr_title' : 'inv.pay_title')"
          (closed)="closeTransfer()"
          [busy]="saving.busy()"
        >
          <p class="text-xs text-slate-400">
            {{ i18n.t(due.sandbox ? 'inv.vietqr_sub' : 'inv.pay_hint') }}
          </p>
          <div class="flex flex-col sm:flex-row items-center gap-6">
            @if (!due.sandbox && due.qrImageUrl) {
              <div class="bg-white p-3 rounded-2xl shadow-xl shrink-0">
                <img
                  [src]="due.qrImageUrl"
                  alt="VietQR"
                  class="w-48 h-48 object-contain rounded-xl"
                />
              </div>
            }
            <dl class="space-y-2.5 text-xs flex-1 w-full">
              @if (!due.sandbox) {
                <div>
                  <dt class="text-slate-400 text-[11px]">{{ i18n.t('inv.bank_name') }}</dt>
                  <dd class="font-semibold text-white">{{ due.bankName }}</dd>
                </div>
                <div>
                  <dt class="text-slate-400 text-[11px]">{{ i18n.t('inv.bank_account') }}</dt>
                  <dd class="font-mono font-bold text-emerald-400 text-sm select-all">
                    {{ due.accountNumber }}
                  </dd>
                </div>
                <div>
                  <dt class="text-slate-400 text-[11px]">{{ i18n.t('inv.bank_holder') }}</dt>
                  <dd class="font-semibold text-white uppercase">{{ due.accountHolderName }}</dd>
                </div>
              }
              <div>
                <dt class="text-slate-400 text-[11px]">{{ i18n.t('inv.bank_amount') }}</dt>
                <dd>
                  <span class="font-bold text-amber-400 text-base">
                    {{ due.amountVnd | appMoney: 'VND' }}
                  </span>
                  <span class="text-[10px] text-slate-400 block">
                    ({{ due.amountUsd | appMoney }})
                  </span>
                </dd>
              </div>
              <div>
                <dt class="text-slate-400 text-[11px]">{{ i18n.t('inv.bank_memo') }}</dt>
                <dd>
                  <span
                    class="font-mono font-bold text-brand-400 bg-slate-900 px-2 py-1 rounded select-all"
                    >{{ due.transferMemo }}</span
                  >
                </dd>
              </div>
            </dl>
          </div>
          <div class="pt-4 border-t border-slate-800 flex gap-3">
            @if (due.sandbox) {
              <button
                type="button"
                (click)="simulateTransfer()"
                [disabled]="saving.busy()"
                class="disabled:opacity-50 w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-all"
              >
                {{ i18n.t('inv.bank_confirmed_btn') }}
              </button>
            }
            <button
              type="button"
              (click)="closeTransfer()"
              class="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
            >
              {{ i18n.t('btn.close') }}
            </button>
          </div>
        </app-dialog>
      }
    </div>
  `,
})
export class InvoicesComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly i18n = inject(TranslationService);
  private readonly invoiceService = inject(InvoiceService);
  private readonly toast = inject(ToastService);
  protected readonly badge = invoiceBadge;

  readonly invoices = signal<Invoice[]>([]);
  /** Unknown until the API answers; the buttons that depend on it wait. */
  readonly options = signal<BillingOptions | null>(null);
  protected readonly detail = signal<Invoice | null>(null);
  /** What to transfer for the invoice being paid. */
  readonly transfer = signal<VietQrResponse | null>(null);
  private paying = '';

  readonly page = signal(0);
  readonly pageSize = signal(10);
  readonly total = signal(0);
  readonly totalPages = signal(1);
  protected readonly invoicesLoad = loader();
  protected readonly saving = new Action();
  protected readonly exporting = new Action();
  protected readonly downloading = new Action();

  ngOnInit(): void {
    this.invoiceService.options().subscribe({
      next: ({ data }) => this.options.set(data),
      // Without it the page still shows the invoices, only without these buttons.
      error: () => undefined,
    });
    this.loadInvoices();
  }

  loadInvoices(): void {
    const page$ = this.invoiceService.getMyInvoices(this.page(), this.pageSize());
    this.invoicesLoad.run(page$, ({ data }) => {
      this.invoices.set(data.content);
      this.total.set(data.totalElements);
      this.totalPages.set(data.totalPages);
    });
  }

  onPageChange(p: number): void {
    this.page.set(p);
    this.loadInvoices();
  }

  onPageSizeChange(s: number): void {
    this.pageSize.set(s);
    this.onPageChange(0);
  }

  generateInvoiceNow(): void {
    this.saving.run(this.invoiceService.generateInvoice(), {
      next: () => {
        this.toast.success(this.i18n.t('inv.generated'));
        // Newest first, so the new invoice is on the first page.
        this.onPageChange(0);
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('inv.generate_failed')),
    });
  }

  pay(invoice: Invoice): void {
    this.saving.run(this.invoiceService.getVietQr(invoice.id), {
      next: ({ data }) => {
        this.paying = invoice.id;
        this.transfer.set(data);
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('inv.qr_failed')),
    });
  }

  /** The bank may have confirmed meanwhile. */
  protected closeTransfer(): void {
    this.transfer.set(null);
    this.loadInvoices();
  }

  protected simulateTransfer(): void {
    this.saving.run(this.invoiceService.simulateVietQrTransfer(this.paying), {
      next: () => {
        this.toast.success(this.i18n.t('inv.sandbox_paid'));
        this.closeTransfer();
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('inv.confirm_failed')),
    });
  }

  downloadPdf(invoice: Invoice): void {
    this.downloading.run(this.invoiceService.downloadInvoicePdf(invoice.id), {
      next: (pdf) => {
        saveFile(pdf, `Invoice-${invoice.invoiceNumber}.pdf`);
        this.toast.success(this.i18n.t('inv.pdf_done'));
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('inv.pdf_failed')),
    });
  }

  exportCsv(): void {
    this.exporting.run(this.invoiceService.exportInvoicesCsv(), {
      next: (csv) => {
        saveFile(csv, `invoices_${new Date().toISOString().slice(0, 10)}.csv`);
        this.toast.success(this.i18n.t('inv.csv_done'));
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('inv.csv_failed')),
    });
  }
}
