import { CurrencyPipe, formatNumber } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PaginationComponent } from '../../../core/components/pagination.component';
import { AdminInvoice, AdminSubscription, PageResponse } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { InvoiceService } from '../../../core/services/invoice.service';
import { SubscriptionService } from '../../../core/services/subscription.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { loader } from '../../../core/utils/loader';

type Tab = 'plans' | 'invoices';
const STATUSES = {
  plans: ['ACTIVE', 'CANCELLED'],
  invoices: ['PENDING', 'PAID', 'FAILED'],
} as const;
const GOOD = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
const OPEN = 'bg-amber-500/10 text-amber-400 border-amber-500/20';
const ENDED = 'bg-slate-500/10 text-slate-400 border-slate-500/20';

/** What every organization subscribed to and was billed. Read-only. */
@Component({
  selector: 'app-admin-customer-billing',
  standalone: true,
  imports: [
    CardTableDirective,
    CurrencyPipe,
    FormsModule,
    LoadStateComponent,
    LocalizedDatePipe,
    PaginationComponent,
  ],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">{{ t('admin.billing_title') }}</h1>
        <p class="text-sm text-slate-400 mt-1">{{ t('admin.billing_sub') }}</p>
      </div>

      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div class="flex gap-2" role="tablist">
          @for (item of tabs; track item.id) {
            <button
              type="button"
              role="tab"
              [attr.aria-selected]="tab() === item.id"
              (click)="open(item.id)"
              class="px-4 py-2 rounded-xl text-xs font-semibold border transition-all"
              [class]="
                tab() === item.id
                  ? 'bg-brand-600 border-brand-500 text-white'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
              "
            >
              {{ t(item.label) }}
            </button>
          }
        </div>
        <select
          [ngModel]="status()"
          (ngModelChange)="filter($event)"
          [attr.aria-label]="t('admin.th_status')"
          data-testid="status-filter"
          class="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200"
        >
          <option value="">{{ t('support.all_statuses') }}</option>
          @for (code of statuses[tab()]; track code) {
            <option [value]="code">{{ statusLabel(code) }}</option>
          }
        </select>
      </div>

      <div class="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
        <app-load-state [of]="listLoad" (retry)="load()">
          <div appCardTable class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="bg-slate-900/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold"
              >
                @if (tab() === 'plans') {
                  <tr>
                    <th class="py-3.5 px-6">{{ t('admin.th_customer') }}</th>
                    <th class="py-3.5 px-6">{{ t('products.th_name') }}</th>
                    <th class="py-3.5 px-6">{{ t('products.th_price') }}</th>
                    <th class="py-3.5 px-6">{{ t('admin.th_coupon') }}</th>
                    <th class="py-3.5 px-6">{{ t('admin.th_status') }}</th>
                    <th class="py-3.5 px-6">{{ t('admin.th_subscribed') }}</th>
                  </tr>
                } @else {
                  <tr>
                    <th class="py-3.5 px-6">{{ t('inv.th_number') }}</th>
                    <th class="py-3.5 px-6">{{ t('admin.th_customer') }}</th>
                    <th class="py-3.5 px-6">{{ t('admin.th_period') }}</th>
                    <th class="py-3.5 px-6">{{ t('inv.th_amount') }}</th>
                    <th class="py-3.5 px-6">{{ t('admin.th_status') }}</th>
                    <th class="py-3.5 px-6">{{ t('inv.th_date') }}</th>
                    <th class="py-3.5 px-6 text-right">{{ t('inv.th_actions') }}</th>
                  </tr>
                }
              </thead>
              <tbody class="divide-y divide-slate-800/60">
                @for (sub of plans(); track sub.id) {
                  <tr class="hover:bg-slate-900/40 transition-all">
                    <td class="py-4 px-6">
                      <span class="block font-semibold text-white">{{
                        sub.organization.name
                      }}</span>
                      <span class="text-slate-400 font-mono">{{ sub.user.email }}</span>
                    </td>
                    <td class="py-4 px-6 text-slate-200">
                      {{ sub.product.name }}
                      <span class="text-slate-400">· {{ t('plan.' + sub.product.planType) }}</span>
                    </td>
                    <td class="py-4 px-6 font-mono text-slate-200 whitespace-nowrap">
                      {{ sub.product.basePrice | currency: 'USD' }}
                    </td>
                    <td class="py-4 px-6 font-mono text-slate-300">{{ sub.couponCode || '—' }}</td>
                    <td class="py-4 px-6">
                      <span [class]="badge(sub.status)">{{ statusLabel(sub.status) }}</span>
                    </td>
                    <td class="py-4 px-6 text-slate-400">
                      {{ sub.createdAt | appDate: 'mediumDate' }}
                      @if (sub.cancelledAt) {
                        <span class="block">
                          {{
                            t('admin.cancelled_on', {
                              date: (sub.cancelledAt | appDate: 'mediumDate') ?? '',
                            })
                          }}
                        </span>
                      }
                    </td>
                  </tr>
                }
                @for (inv of invoices(); track inv.id) {
                  <tr class="hover:bg-slate-900/40 transition-all">
                    <td class="py-4 px-6 font-mono font-bold text-white whitespace-nowrap">
                      {{ inv.invoiceNumber }}
                    </td>
                    <td class="py-4 px-6">
                      <span class="block font-semibold text-white">{{
                        inv.organization.name
                      }}</span>
                      <span class="text-slate-400 font-mono">{{ inv.user.email }}</span>
                    </td>
                    <td class="py-4 px-6 font-mono text-slate-300">{{ period(inv) }}</td>
                    <td class="py-4 px-6 font-mono text-slate-200 whitespace-nowrap">
                      <span class="block font-bold text-white">{{
                        inv.amount | currency: 'USD'
                      }}</span>
                      @if (inv.amountVnd) {
                        <span class="text-slate-400">{{ vnd(inv.amountVnd) }}</span>
                      }
                    </td>
                    <td class="py-4 px-6">
                      <span [class]="badge(inv.status)">{{ statusLabel(inv.status) }}</span>
                    </td>
                    <td class="py-4 px-6 text-slate-400">
                      {{ inv.createdAt | appDate: 'mediumDate' }}
                    </td>
                    <td class="py-4 px-6 text-right">
                      <button
                        type="button"
                        (click)="downloadPdf(inv)"
                        class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold border border-slate-700 whitespace-nowrap"
                      >
                        {{ t('inv.pdf_btn') }}
                      </button>
                    </td>
                  </tr>
                }
                @if (total() === 0) {
                  <tr>
                    <td
                      [attr.colspan]="tab() === 'plans' ? 6 : 7"
                      class="text-center py-10 text-slate-400"
                    >
                      {{ t(tab() === 'plans' ? 'admin.no_plans' : 'admin.no_invoices') }}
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
            (pageChange)="goTo($event)"
            (pageSizeChange)="pageSize.set($event); goTo(0)"
          />
        </app-load-state>
      </div>
    </div>
  `,
})
export class AdminCustomerBillingComponent implements OnInit {
  private readonly subscriptionService = inject(SubscriptionService);
  private readonly invoiceService = inject(InvoiceService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(TranslationService);
  protected readonly t = this.i18n.t;

  protected readonly statuses = STATUSES;
  protected readonly tabs: { id: Tab; label: string }[] = [
    { id: 'plans', label: 'admin.tab_plans' },
    { id: 'invoices', label: 'admin.tab_invoices' },
  ];

  readonly tab = signal<Tab>('plans');
  readonly status = signal('');
  readonly plans = signal<AdminSubscription[]>([]);
  readonly invoices = signal<AdminInvoice[]>([]);
  protected readonly listLoad = loader();
  readonly page = signal(0);
  readonly pageSize = signal(10);
  readonly total = signal(0);
  readonly totalPages = signal(1);

  ngOnInit(): void {
    this.load();
  }

  open(tab: Tab): void {
    if (tab === this.tab()) return;
    this.tab.set(tab);
    this.plans.set([]);
    this.invoices.set([]);
    this.listLoad.reset();
    this.filter('');
  }

  filter(status: string): void {
    this.status.set(status);
    this.goTo(0);
  }

  goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  load(): void {
    const status = this.status();
    const show = <T>(result: PageResponse<T>, rows: { set(value: T[]): void }) => {
      rows.set(result.content);
      this.total.set(result.totalElements);
      this.totalPages.set(result.totalPages);
    };
    if (this.tab() === 'plans') {
      this.listLoad.run(
        this.subscriptionService.getAllSubscriptions(this.page(), this.pageSize(), status),
        (res) => show(res.data, this.plans),
      );
    } else {
      this.listLoad.run(
        this.invoiceService.getAllInvoices(this.page(), this.pageSize(), status),
        (res) => show(res.data, this.invoices),
      );
    }
  }

  statusLabel(code: string): string {
    return this.t(`${this.tab() === 'plans' ? 'plan_status' : 'invoice_status'}.${code}`);
  }

  badge(status: string): string {
    const colour =
      status === 'ACTIVE' || status === 'PAID' ? GOOD : status === 'PENDING' ? OPEN : ENDED;
    return `px-2.5 py-1 rounded-full font-semibold border whitespace-nowrap ${colour}`;
  }

  /** Billing months are UTC months, whatever the time zone of the reader. */
  period(invoice: AdminInvoice): string {
    return invoice.periodStart?.slice(0, 7) ?? '—';
  }

  vnd(amount: number): string {
    return this.t('inv.vnd', { amount: formatNumber(amount, this.i18n.currentLang(), '1.0-0') });
  }

  downloadPdf(invoice: AdminInvoice): void {
    this.invoiceService.downloadInvoicePdf(invoice.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `Invoice-${invoice.invoiceNumber}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.toast.error(this.t('inv.pdf_failed')),
    });
  }
}
