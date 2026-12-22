import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { AuthService } from '../../../core/services/auth.service';
import { InvoiceService } from '../../../core/services/invoice.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { PaginationComponent } from '../../../core/components/pagination.component';
import { Invoice, VietQrResponse } from '../../../core/models';

import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';

@Component({
  selector: 'app-invoices',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    PaginationComponent,
    HasPermissionDirective,
    LocalizedDatePipe,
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
            (click)="exportCsv()"
            class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 shadow-md transition-all flex items-center gap-2"
          >
            {{ i18n.t('inv.export_csv') }}
          </button>
          @if (sandbox()) {
            <button
              *appHasPermission="'billing:manage'"
              (click)="generateInvoiceNow()"
              class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20 transition-all flex items-center gap-2"
            >
              {{ i18n.t('inv.auto_btn') }}
            </button>
          }
        </div>
      </div>

      <!-- Invoices Table -->
      <div class="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead
              class="bg-slate-900/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold"
            >
              <tr>
                <th class="py-3.5 px-6">{{ i18n.t('inv.th_number') }}</th>
                <th class="py-3.5 px-6">{{ i18n.t('inv.th_date') }}</th>
                <th class="py-3.5 px-6">{{ i18n.t('inv.th_amount') }}</th>
                <th class="py-3.5 px-6">{{ i18n.t('inv.th_status') }}</th>
                <th class="py-3.5 px-6 text-right">{{ i18n.t('inv.th_actions') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60">
              @if (paginatedInvoices().length === 0) {
                <tr>
                  <td colspan="5" class="text-center py-10 text-slate-400">
                    {{ i18n.t('dashboard.no_invoices') }}
                  </td>
                </tr>
              }
              @for (inv of paginatedInvoices(); track inv) {
                <tr class="hover:bg-slate-900/40 transition-all">
                  <td class="py-4 px-6 font-mono font-bold text-white">{{ inv.invoiceNumber }}</td>
                  <td class="py-4 px-6 text-slate-400">{{ inv.createdAt | appDate: 'medium' }}</td>
                  <td class="py-4 px-6 font-bold text-white text-sm">
                    {{ inv.amount | currency: 'USD' }}
                  </td>
                  <td class="py-4 px-6">
                    <span
                      [class]="
                        inv.status === 'PAID'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                      "
                      class="px-2.5 py-1 rounded-full font-semibold border"
                    >
                      {{ i18n.t('invoice_status.' + inv.status) }}
                    </span>
                  </td>
                  <td class="py-4 px-6 text-right space-x-2">
                    @if (sandbox() && inv.status === 'PENDING' && auth.can('billing:manage')) {
                      <button
                        (click)="openVietQrModal(inv.id)"
                        class="px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 font-semibold border border-emerald-500/20 transition-all inline-flex items-center gap-1"
                      >
                        {{ i18n.t('inv.pay_vietqr') }}
                      </button>
                    }
                    <button
                      (click)="downloadPdf(inv)"
                      class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold border border-slate-700 transition-all inline-flex items-center gap-1"
                    >
                      <svg
                        class="w-3.5 h-3.5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          stroke-width="2"
                          d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                        />
                      </svg>
                      {{ i18n.t('inv.pdf_btn') }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <!-- Pagination Bar -->
        <app-pagination
          [currentPage]="page()"
          [pageSize]="pageSize()"
          [totalElements]="invoices().length"
          [totalPages]="totalPages()"
          (pageChange)="onPageChange($event)"
          (pageSizeChange)="onPageSizeChange($event)"
        />
      </div>

      <!-- VietQR Bank Transfer Modal -->
      @if (qrData()) {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
        >
          <div
            class="glass-panel w-full max-w-lg p-6 rounded-3xl border border-slate-700 shadow-2xl relative space-y-6 animate-fade-in"
          >
            <div class="flex items-center justify-between border-b border-slate-800 pb-4">
              <div class="flex items-center gap-2">
                <span class="text-xl">🏦</span>
                <div>
                  <h3 class="text-base font-bold text-white">{{ i18n.t('inv.vietqr_title') }}</h3>
                  <p class="text-xs text-slate-400">{{ i18n.t('inv.vietqr_sub') }}</p>
                </div>
              </div>
              <button (click)="qrData.set(null)" class="text-slate-400 hover:text-white text-lg">
                ✕
              </button>
            </div>
            <div class="flex flex-col sm:flex-row items-center gap-6">
              <!-- QR Image -->
              @if (!qrData()?.sandbox && qrData()?.qrImageUrl) {
                <div class="bg-white p-3 rounded-2xl shadow-xl shrink-0">
                  <img
                    [src]="qrData()?.qrImageUrl"
                    alt="VietQR"
                    class="w-48 h-48 object-contain rounded-xl"
                  />
                </div>
              }
              <!-- Transfer Info -->
              <div class="space-y-2.5 text-xs flex-1 w-full">
                @if (!qrData()?.sandbox) {
                  <div>
                    <span class="text-slate-400 block text-[11px]">{{
                      i18n.t('inv.bank_name')
                    }}</span>
                    <span class="font-semibold text-white">{{ qrData()?.bankName }}</span>
                  </div>
                  <div>
                    <span class="text-slate-400 block text-[11px]">{{
                      i18n.t('inv.bank_account')
                    }}</span>
                    <span class="font-mono font-bold text-emerald-400 text-sm select-all">{{
                      qrData()?.accountNumber
                    }}</span>
                  </div>
                  <div>
                    <span class="text-slate-400 block text-[11px]">{{
                      i18n.t('inv.bank_holder')
                    }}</span>
                    <span class="font-semibold text-white uppercase">{{
                      qrData()?.accountHolderName
                    }}</span>
                  </div>
                }
                <div>
                  <span class="text-slate-400 block text-[11px]">{{
                    i18n.t('inv.bank_amount')
                  }}</span>
                  <span class="font-bold text-amber-400 text-base">{{
                    i18n.t('inv.vnd', { amount: (qrData()?.amountVnd | number) ?? '' })
                  }}</span>
                  <span class="text-[10px] text-slate-400 block"
                    >({{ qrData()?.amountUsd | currency: 'USD' }})</span
                  >
                </div>
                <div>
                  <span class="text-slate-400 block text-[11px]">{{
                    i18n.t('inv.bank_memo')
                  }}</span>
                  <span
                    class="font-mono font-bold text-brand-400 bg-slate-900 px-2 py-1 rounded select-all"
                    >{{ qrData()?.transferMemo }}</span
                  >
                </div>
              </div>
            </div>
            <!-- Actions -->
            <div class="pt-4 border-t border-slate-800 flex gap-3">
              @if (qrData()?.sandbox) {
                <button
                  (click)="confirmPaymentManual()"
                  class="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs shadow-lg shadow-emerald-500/25 transition-all"
                >
                  {{ i18n.t('inv.bank_confirmed_btn') }}
                </button>
              }
              <button
                (click)="qrData.set(null)"
                class="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
              >
                {{ i18n.t('btn.close') }}
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class InvoicesComponent implements OnInit {
  public auth = inject(AuthService);
  private invoiceService = inject(InvoiceService);
  private toastService = inject(ToastService);
  public i18n = inject(TranslationService);

  public invoices = signal<Invoice[]>([]);
  public qrData = signal<VietQrResponse | null>(null);
  public activeInvoiceId = signal<string | null>(null);

  // Pagination
  public page = signal(0);
  public pageSize = signal(5);

  readonly sandbox = signal(false);
  ngOnInit(): void {
    this.invoiceService.sandbox().subscribe({
      next: (res) => this.sandbox.set(res.data.enabled),
      error: () => this.sandbox.set(false),
    });
    this.loadInvoices();
  }

  loadInvoices(): void {
    this.invoiceService.getMyInvoices().subscribe({
      next: (res) => this.invoices.set(res.data),
    });
  }

  paginatedInvoices(): Invoice[] {
    const start = this.page() * this.pageSize();
    return this.invoices().slice(start, start + this.pageSize());
  }

  totalPages(): number {
    return Math.max(1, Math.ceil(this.invoices().length / this.pageSize()));
  }

  onPageChange(p: number): void {
    this.page.set(p);
  }

  onPageSizeChange(s: number): void {
    this.pageSize.set(s);
    this.page.set(0);
  }

  generateInvoiceNow(): void {
    this.invoiceService.generateInvoice().subscribe({
      next: () => {
        this.toastService.success(this.i18n.t('inv.generated'));
        this.loadInvoices();
      },
      error: (err) =>
        this.toastService.error(err.error?.message || this.i18n.t('inv.generate_failed')),
    });
  }

  downloadPdf(inv: Invoice): void {
    this.toastService.info(this.i18n.t('inv.pdf_downloading'));
    this.invoiceService.downloadInvoicePdf(inv.id).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Invoice-${inv.invoiceNumber || inv.id}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.toastService.success(this.i18n.t('inv.pdf_done'));
      },
      error: () => this.toastService.error(this.i18n.t('inv.pdf_failed')),
    });
  }

  openVietQrModal(invoiceId: string): void {
    this.activeInvoiceId.set(invoiceId);
    this.invoiceService.getVietQr(invoiceId).subscribe({
      next: (res) => this.qrData.set(res.data),
      error: (err) => this.toastService.error(err.error?.message || this.i18n.t('inv.qr_failed')),
    });
  }

  confirmPaymentManual(): void {
    const id = this.activeInvoiceId();
    if (!id) return;

    // Sandbox: the backend replays the same settlement path a signed bank webhook triggers.
    this.invoiceService.simulateVietQrTransfer(id).subscribe({
      next: () => {
        this.toastService.success(this.i18n.t('inv.sandbox_paid'));
        this.qrData.set(null);
        this.loadInvoices();
      },
      error: (err) =>
        this.toastService.error(err.error?.message || this.i18n.t('inv.confirm_failed')),
    });
  }

  exportCsv(): void {
    this.toastService.info(this.i18n.t('inv.csv_preparing'));
    this.invoiceService.exportInvoicesCsv().subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `invoices_export_${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.toastService.success(this.i18n.t('inv.csv_done'));
      },
      error: (err) => {
        this.toastService.error(err.error?.message || this.i18n.t('inv.csv_failed'));
      },
    });
  }
}
