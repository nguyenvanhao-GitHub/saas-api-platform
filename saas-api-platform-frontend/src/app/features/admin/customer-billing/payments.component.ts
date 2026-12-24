import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { PaginationComponent } from '../../../core/components/pagination.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { AdminPayment, ResolvePaymentDto } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { MoneyPipe } from '../../../core/pipes/localized-number.pipe';
import { InvoiceService } from '../../../core/services/invoice.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { Action } from '../../../core/utils/action';
import { loader } from '../../../core/utils/loader';

const NEEDS_DECISION: AdminPayment['status'][] = ['REVIEW_REQUIRED', 'DUPLICATE_PAYMENT'];

/**
 * Money that arrived at the bank. A transfer that matches no unpaid invoice waits here
 * until somebody says which invoice it pays or that it was sent back.
 */
@Component({
  selector: 'app-admin-payments',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block space-y-4' },
  imports: [
    CardTableDirective,
    DialogComponent,
    FormsModule,
    LoadStateComponent,
    LocalizedDatePipe,
    MoneyPipe,
    PaginationComponent,
  ],
  template: `
    <label class="flex items-center gap-2 text-xs text-slate-300">
      <input
        type="checkbox"
        name="open"
        [ngModel]="view() === 'OPEN'"
        (ngModelChange)="show($event ? 'OPEN' : 'ALL')"
      />
      {{ t('pay.only_open') }}
    </label>

    <div class="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
      <app-load-state [of]="listLoad" (retry)="load()">
        <div appCardTable class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead
              class="bg-slate-900/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold"
            >
              <tr>
                <th class="py-3.5 px-6">{{ t('pay.th_received') }}</th>
                <th class="py-3.5 px-6">{{ t('pay.th_reference') }}</th>
                <th class="py-3.5 px-6">{{ t('pay.th_amount') }}</th>
                <th class="py-3.5 px-6">{{ t('pay.th_memo') }}</th>
                <th class="py-3.5 px-6">{{ t('pay.th_invoice') }}</th>
                <th class="py-3.5 px-6">{{ t('admin.th_status') }}</th>
                <th class="py-3.5 px-6 text-right">{{ t('inv.th_actions') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-800/60">
              @for (transfer of transfers(); track transfer.id) {
                <tr class="hover:bg-slate-900/40 transition-all">
                  <td class="py-4 px-6 text-slate-400">
                    {{ transfer.createdAt | appDate: 'short' }}
                  </td>
                  <td class="py-4 px-6 text-slate-300">
                    <span class="block font-mono">{{ transfer.transactionReference }}</span>
                    <span class="text-slate-400">{{ transfer.bankName }}</span>
                  </td>
                  <td class="py-4 px-6 font-mono font-bold text-white whitespace-nowrap">
                    {{ transfer.amount | appMoney: 'VND' }}
                  </td>
                  <td class="py-4 px-6 text-slate-300 break-words">{{ transfer.memo || '—' }}</td>
                  <td class="py-4 px-6 text-slate-300">
                    <span class="block font-mono">{{
                      transfer.invoice?.invoiceNumber ?? '—'
                    }}</span>
                    <span class="text-slate-400">{{ transfer.organization?.name }}</span>
                  </td>
                  <td class="py-4 px-6">
                    <span
                      class="px-2.5 py-1 rounded-full font-semibold border whitespace-nowrap"
                      [class]="
                        open(transfer)
                          ? 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                          : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      "
                    >
                      {{ t('payment_status.' + transfer.status) }}
                    </span>
                  </td>
                  <td class="py-4 px-6 text-right">
                    @if (open(transfer)) {
                      <button type="button" (click)="decide(transfer)" class="btn-quiet">
                        {{ t('pay.resolve') }}
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="7" class="text-center py-10 text-slate-400">
                    {{ t(view() === 'OPEN' ? 'pay.none_open' : 'pay.none') }}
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

    @if (deciding(); as transfer) {
      <app-dialog
        [heading]="t('pay.resolve_title', { reference: transfer.transactionReference })"
        (closed)="deciding.set(null)"
        [busy]="saving.busy()"
      >
        <form ngNativeValidate (ngSubmit)="resolve(transfer)" class="space-y-4">
          <p class="text-xs text-slate-300">
            {{ transfer.amount | appMoney: 'VND' }}
            @if (transfer.memo) {
              · {{ transfer.memo }}
            }
          </p>
          <label class="flex items-start gap-2 text-xs text-slate-300">
            <input type="radio" name="action" value="APPLY" [(ngModel)]="form.action" />
            {{ t('pay.apply') }}
          </label>
          <label class="flex items-start gap-2 text-xs text-slate-300">
            <input type="radio" name="action" value="REFUND" [(ngModel)]="form.action" />
            {{ t('pay.refund') }}
          </label>
          @if (form.action === 'APPLY') {
            <label class="field-label">
              {{ t('inv.th_number') }}
              <input
                name="invoiceNumber"
                required
                maxlength="64"
                autocomplete="off"
                [(ngModel)]="form.invoiceNumber"
                class="field font-mono uppercase"
              />
            </label>
          }
          <label class="field-label">
            {{ t('pay.note') }}
            <input name="note" maxlength="255" [(ngModel)]="form.note" class="field" />
          </label>
          <div class="flex justify-end gap-3">
            <button
              type="button"
              (click)="deciding.set(null)"
              [disabled]="saving.busy()"
              class="btn-plain"
            >
              {{ t('btn.cancel') }}
            </button>
            <button type="submit" [disabled]="saving.busy()" class="btn-main">
              {{ t('common.save') }}
            </button>
          </div>
        </form>
      </app-dialog>
    }
  `,
})
export class AdminPaymentsComponent implements OnInit {
  private readonly invoices = inject(InvoiceService);
  private readonly toast = inject(ToastService);
  protected readonly t = inject(TranslationService).t;

  protected readonly view = signal<'OPEN' | 'ALL'>('OPEN');
  protected readonly transfers = signal<AdminPayment[]>([]);
  protected readonly deciding = signal<AdminPayment | null>(null);
  protected form: ResolvePaymentDto = { action: 'APPLY' };
  protected readonly listLoad = loader();
  protected readonly saving = new Action();
  protected readonly page = signal(0);
  protected readonly pageSize = signal(10);
  protected readonly total = signal(0);
  protected readonly totalPages = signal(1);

  ngOnInit(): void {
    this.load();
  }

  protected open(transfer: AdminPayment): boolean {
    return NEEDS_DECISION.includes(transfer.status);
  }

  protected show(view: 'OPEN' | 'ALL'): void {
    this.view.set(view);
    this.goTo(0);
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected load(): void {
    const page$ = this.invoices.getPayments(this.page(), this.pageSize(), this.view());
    this.listLoad.run(page$, ({ data }) => {
      this.transfers.set(data.content);
      this.total.set(data.totalElements);
      this.totalPages.set(data.totalPages);
    });
  }

  protected decide(transfer: AdminPayment): void {
    this.form = { action: 'APPLY', invoiceNumber: transfer.invoice?.invoiceNumber ?? '', note: '' };
    this.deciding.set(transfer);
  }

  protected resolve(transfer: AdminPayment): void {
    const { action, invoiceNumber, note } = this.form;
    const decision: ResolvePaymentDto = {
      action,
      ...(action === 'APPLY' && { invoiceNumber: invoiceNumber?.trim().toUpperCase() }),
      ...(note?.trim() && { note: note.trim() }),
    };
    this.saving.run(this.invoices.resolvePayment(transfer.id, decision), {
      next: () => {
        this.toast.success(this.t('pay.resolved'));
        this.deciding.set(null);
        this.load();
      },
      error: (error: unknown) => this.toast.failure(error, this.t('pay.resolve_failed')),
    });
  }
}
