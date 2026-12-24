import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { PaginationComponent } from '../../../core/components/pagination.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { AdminInvoice, AdminSubscription, PageResponse } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { MoneyPipe } from '../../../core/pipes/localized-number.pipe';
import { InvoiceService } from '../../../core/services/invoice.service';
import { SubscriptionService } from '../../../core/services/subscription.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { Action } from '../../../core/utils/action';
import { loader } from '../../../core/utils/loader';
import { saveFile } from '../../../core/utils/save-file';
import { invoiceBadge } from '../../billing/invoice-badge';
import { InvoiceLinesComponent } from '../../billing/invoice-lines.component';
import { AdminPaymentsComponent } from './payments.component';

type Tab = 'plans' | 'invoices' | 'payments';
const STATUSES = {
  plans: ['ACTIVE', 'CANCELLED'],
  invoices: ['PENDING', 'PAID', 'CANCELLED', 'FAILED'],
  payments: [],
} as const;

/** What every organization subscribed to, was billed and paid. */
@Component({
  selector: 'app-admin-customer-billing',
  standalone: true,
  imports: [
    AdminPaymentsComponent,
    CardTableDirective,
    DialogComponent,
    FormsModule,
    InvoiceLinesComponent,
    LoadStateComponent,
    LocalizedDatePipe,
    MoneyPipe,
    PaginationComponent,
  ],
  template: `
    <div class="space-y-6">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">{{ t('admin.billing_title') }}</h1>
        <p class="text-sm text-slate-400 mt-1">{{ t('admin.billing_sub') }}</p>
      </div>

      <div class="flex gap-2 overflow-x-auto" role="tablist">
        @for (item of tabs; track item.id) {
          <button
            type="button"
            role="tab"
            [attr.aria-selected]="tab() === item.id"
            (click)="open(item.id)"
            class="px-4 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap transition-all"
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

      @if (tab() === 'payments') {
        <app-admin-payments />
      } @else {
        <form (ngSubmit)="find()" class="flex flex-col sm:flex-row gap-2 sm:items-center">
          <input
            type="search"
            name="search"
            maxlength="100"
            [(ngModel)]="query"
            [placeholder]="t(searchHint())"
            [attr.aria-label]="t(searchHint())"
            class="flex-1 min-w-0 sm:max-w-md px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
          />
          <button type="submit" class="btn-plain">{{ t('admin.search_btn') }}</button>
          <select
            name="status"
            [ngModel]="status()"
            (ngModelChange)="filter($event)"
            [attr.aria-label]="t('admin.th_status')"
            data-testid="status-filter"
            class="sm:ml-auto bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200"
          >
            <option value="">{{ t('support.all_statuses') }}</option>
            @for (code of statuses[tab()]; track code) {
              <option [value]="code">{{ statusLabel(code) }}</option>
            }
          </select>
        </form>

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
                        <span class="text-slate-400">· {{ t('plan.' + sub.planType) }}</span>
                      </td>
                      <td class="py-4 px-6 font-mono text-slate-200 whitespace-nowrap">
                        {{ sub.basePrice | appMoney }}
                      </td>
                      <td class="py-4 px-6 font-mono text-slate-300">
                        {{ sub.couponCode || '—' }}
                      </td>
                      <td class="py-4 px-6">
                        <span
                          class="px-2.5 py-1 rounded-full font-semibold border whitespace-nowrap"
                          [class]="
                            sub.status === 'ACTIVE'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                              : 'bg-slate-500/10 text-slate-400 border-slate-500/20'
                          "
                        >
                          {{ statusLabel(sub.status) }}
                        </span>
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
                      <td class="py-4 px-6 font-mono text-slate-300">
                        {{ inv.periodStart?.slice(0, 7) ?? '—' }}
                      </td>
                      <td class="py-4 px-6 font-mono text-slate-200 whitespace-nowrap">
                        <span class="block font-bold text-white">{{ inv.amount | appMoney }}</span>
                        <span class="text-slate-400">{{ inv.amountVnd | appMoney: 'VND' }}</span>
                      </td>
                      <td class="py-4 px-6">
                        <span [class]="badge(inv.status)">{{ statusLabel(inv.status) }}</span>
                      </td>
                      <td class="py-4 px-6 text-slate-400">
                        {{ inv.createdAt | appDate: 'mediumDate' }}
                      </td>
                      <td class="py-4 px-6">
                        <div class="flex flex-wrap justify-end gap-2">
                          @if (inv.breakdown || inv.cancelReason) {
                            <button type="button" (click)="detail.set(inv)" class="btn-quiet">
                              {{ t('inv.details') }}
                            </button>
                          }
                          <button
                            type="button"
                            (click)="downloadPdf(inv)"
                            [disabled]="saving.busy()"
                            class="btn-quiet"
                          >
                            {{ t('inv.pdf_btn') }}
                          </button>
                          @if (inv.status === 'PENDING') {
                            <button type="button" (click)="startCancel(inv)" class="btn-danger">
                              {{ t('admin.cancel_invoice') }}
                            </button>
                          }
                        </div>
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
      }

      @if (detail(); as inv) {
        <app-dialog
          [heading]="t('inv.details_title', { number: inv.invoiceNumber })"
          (closed)="detail.set(null)"
        >
          @if (inv.cancelReason) {
            <p class="text-xs text-amber-200">
              {{ t('inv.cancelled_because', { reason: inv.cancelReason }) }}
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

      @if (cancelling(); as inv) {
        <app-dialog
          [heading]="t('admin.cancel_invoice_title', { number: inv.invoiceNumber })"
          (closed)="cancelling.set(null)"
          [busy]="saving.busy()"
        >
          <form ngNativeValidate (ngSubmit)="cancelInvoice(inv)" class="space-y-4">
            <p class="text-xs text-slate-400">{{ t('admin.cancel_invoice_hint') }}</p>
            <label class="field-label">
              {{ t('admin.reason_for_customer') }}
              <textarea
                name="reason"
                rows="3"
                required
                minlength="3"
                maxlength="255"
                [(ngModel)]="reason"
                class="field"
              ></textarea>
            </label>
            <div class="flex justify-end gap-3">
              <button
                type="button"
                (click)="cancelling.set(null)"
                [disabled]="saving.busy()"
                class="btn-plain"
              >
                {{ t('btn.close') }}
              </button>
              <button type="submit" [disabled]="saving.busy()" class="btn-danger">
                {{ t('admin.cancel_invoice') }}
              </button>
            </div>
          </form>
        </app-dialog>
      }
    </div>
  `,
})
export class AdminCustomerBillingComponent implements OnInit {
  private readonly subscriptionService = inject(SubscriptionService);
  private readonly invoiceService = inject(InvoiceService);
  private readonly toast = inject(ToastService);
  protected readonly t = inject(TranslationService).t;
  protected readonly badge = invoiceBadge;

  protected readonly statuses = STATUSES;
  protected readonly tabs: { id: Tab; label: string }[] = [
    { id: 'plans', label: 'admin.tab_plans' },
    { id: 'invoices', label: 'admin.tab_invoices' },
    { id: 'payments', label: 'admin.tab_payments' },
  ];

  readonly tab = signal<Tab>('plans');
  readonly status = signal('');
  readonly plans = signal<AdminSubscription[]>([]);
  readonly invoices = signal<AdminInvoice[]>([]);
  protected readonly detail = signal<AdminInvoice | null>(null);
  protected readonly cancelling = signal<AdminInvoice | null>(null);
  protected reason = '';
  protected query = '';
  private applied = '';
  protected readonly listLoad = loader();
  protected readonly saving = new Action();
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
    // Looking for one customer goes on in the other list; a status means something else there.
    if (tab !== 'payments') this.filter('');
  }

  protected searchHint(): string {
    return this.tab() === 'plans' ? 'admin.search_customers' : 'admin.search_invoices';
  }

  protected find(): void {
    this.applied = this.query.trim();
    this.goTo(0);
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
    const show = <T>(result: PageResponse<T>, rows: { set(value: T[]): void }) => {
      rows.set(result.content);
      this.total.set(result.totalElements);
      this.totalPages.set(result.totalPages);
    };
    const question = [this.page(), this.pageSize(), this.status(), this.applied] as const;
    if (this.tab() === 'plans') {
      this.listLoad.run(this.subscriptionService.getAllSubscriptions(...question), (res) =>
        show(res.data, this.plans),
      );
    } else {
      this.listLoad.run(this.invoiceService.getAllInvoices(...question), (res) =>
        show(res.data, this.invoices),
      );
    }
  }

  statusLabel(code: string): string {
    return this.t(`${this.tab() === 'plans' ? 'plan_status' : 'invoice_status'}.${code}`);
  }

  protected startCancel(invoice: AdminInvoice): void {
    this.reason = '';
    this.cancelling.set(invoice);
  }

  protected cancelInvoice({ id, invoiceNumber }: AdminInvoice): void {
    this.saving.run(this.invoiceService.cancelInvoice(id, this.reason.trim()), {
      next: ({ data }) => {
        this.invoices.update((list) => list.map((item) => (item.id === id ? data : item)));
        this.cancelling.set(null);
        this.toast.success(this.t('admin.invoice_cancelled', { number: invoiceNumber }));
      },
      error: (error: unknown) => this.toast.failure(error, this.t('admin.cancel_invoice_failed')),
    });
  }

  downloadPdf({ id, invoiceNumber }: AdminInvoice): void {
    this.saving.run(this.invoiceService.downloadInvoicePdf(id), {
      next: (pdf) => saveFile(pdf, `Invoice-${invoiceNumber}.pdf`),
      error: (error: unknown) => this.toast.failure(error, this.t('inv.pdf_failed')),
    });
  }
}
