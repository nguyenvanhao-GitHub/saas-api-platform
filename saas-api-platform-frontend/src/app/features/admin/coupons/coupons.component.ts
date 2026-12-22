import { formatDate } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CouponService } from '../../../core/services/coupon.service';
import { ToastService } from '../../../core/services/toast.service';
import { Coupon, CreateCouponDto } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { TranslationService } from '../../../core/services/translation.service';
import { DialogComponent } from '../../../core/components/dialog.component';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { CardTableDirective } from '../../../core/directives/card-table.directive';
import { ConfirmService } from '../../../core/services/confirm.service';
import { loader } from '../../../core/utils/loader';
import { Action } from '../../../core/utils/action';

@Component({
  selector: 'app-admin-coupons',
  standalone: true,
  imports: [
    CardTableDirective,
    DialogComponent,
    FormsModule,
    LoadStateComponent,
    LocalizedDatePipe,
  ],
  template: `
    <div class="space-y-8">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold text-white tracking-tight">
            {{ i18n.t('coupons.title') }}
          </h1>
          <p class="text-sm text-slate-400 mt-1">
            {{ i18n.t('coupons.subtitle') }}
          </p>
        </div>

        <button
          (click)="openModal()"
          class="shrink-0 whitespace-nowrap px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20 transition-all"
        >
          {{ i18n.t('coupons.create_btn') }}
        </button>
      </div>

      <!-- Add Coupon Modal -->
      @if (showModal()) {
        <app-dialog
          [heading]="i18n.t('coupons.modal_title')"
          (closed)="showModal.set(false)"
          [busy]="saving.busy()"
        >
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label
                for="coupon-newCode"
                class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                >{{ i18n.t('coupons.field_code') }}</label
              >
              <input
                id="coupon-newCode"
                [(ngModel)]="newCode"
                placeholder="SUMMER50"
                class="w-full px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono uppercase outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label
                for="coupon-newType"
                class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                >{{ i18n.t('coupons.field_type') }}</label
              >
              <select
                id="coupon-newType"
                [(ngModel)]="newType"
                class="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
              >
                <option value="PERCENTAGE">{{ i18n.t('coupons.type_percentage') }}</option>
                <option value="FIXED_AMOUNT">{{ i18n.t('coupons.type_fixed') }}</option>
              </select>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label
                for="coupon-newValue"
                class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                >{{ i18n.t('coupons.field_value') }}</label
              >
              <input
                id="coupon-newValue"
                type="number"
                min="0.01"
                step="0.01"
                [attr.max]="newType === 'PERCENTAGE' ? 100 : null"
                [(ngModel)]="newValue"
                class="w-full px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label
                for="coupon-newMaxUses"
                class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                >{{ i18n.t('coupons.field_max_uses') }}</label
              >
              <input
                id="coupon-newMaxUses"
                type="number"
                min="1"
                [(ngModel)]="newMaxUses"
                class="w-full px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
              />
            </div>
          </div>
          <div>
            <label
              for="coupon-expiry"
              class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
              >{{ i18n.t('coupons.field_expires') }}</label
            >
            <input
              id="coupon-expiry"
              type="date"
              [min]="today"
              [(ngModel)]="newExpiry"
              class="w-full px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs outline-none focus:border-brand-500"
            />
          </div>
          <div class="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
            <button
              (click)="showModal.set(false)"
              class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-all"
            >
              {{ i18n.t('btn.cancel') }}
            </button>
            <button
              (click)="createCoupon()"
              [disabled]="saving.busy()"
              class="disabled:opacity-50 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold transition-all"
            >
              {{ i18n.t('coupons.save_btn') }}
            </button>
          </div>
        </app-dialog>
      }

      <!-- Coupons Table -->
      <div class="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
        <app-load-state [of]="couponsLoad" (retry)="loadCoupons()">
          <div appCardTable class="overflow-x-auto">
            <table class="w-full text-left text-xs">
              <thead
                class="bg-slate-900/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider font-semibold"
              >
                <tr>
                  <th class="py-3.5 px-6">{{ i18n.t('coupons.th_code') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('coupons.th_type') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('coupons.th_value') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('coupons.th_uses') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('coupons.th_expires') }}</th>
                  <th class="py-3.5 px-6">{{ i18n.t('coupons.th_status') }}</th>
                  <th class="py-3.5 px-6 text-right">{{ i18n.t('coupons.th_actions') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-800/60">
                @for (c of coupons(); track c.id) {
                  <tr class="hover:bg-slate-900/40 transition-all">
                    <td class="py-4 px-6 font-mono font-bold text-amber-400">{{ c.code }}</td>
                    <td class="py-4 px-6 text-slate-300">
                      {{
                        c.discountType === 'PERCENTAGE'
                          ? i18n.t('coupons.type_percentage')
                          : i18n.t('coupons.type_fixed')
                      }}
                    </td>
                    <td class="py-4 px-6 font-bold text-white">
                      {{ c.discountValue }}{{ c.discountType === 'PERCENTAGE' ? '%' : ' USD' }}
                    </td>
                    <td class="py-4 px-6 text-slate-400">{{ c.timesUsed }} / {{ c.maxUses }}</td>
                    <td class="py-4 px-6 text-slate-400">
                      {{ (c.expiresAt | appDate: 'mediumDate') ?? i18n.t('coupons.no_expiry') }}
                    </td>
                    <td class="py-4 px-6">
                      <span
                        class="px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                        [class]="
                          unusable(c)
                            ? 'bg-slate-700/50 text-slate-300 border-slate-600'
                            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        "
                      >
                        {{ i18n.t(unusable(c) ?? 'coupons.status_active') }}
                      </span>
                    </td>
                    <td class="py-4 px-6 text-right">
                      <button
                        (click)="deleteCoupon(c.id)"
                        [disabled]="changing.busy()"
                        [attr.aria-label]="i18n.t('btn.delete')"
                        class="disabled:opacity-50 p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-all"
                        [title]="i18n.t('btn.delete')"
                      >
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                          />
                        </svg>
                      </button>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="7" class="text-center py-10 text-slate-400">
                      {{ i18n.t('coupons.empty') }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </app-load-state>
      </div>
    </div>
  `,
})
export class AdminCouponsComponent implements OnInit {
  protected readonly i18n = inject(TranslationService);
  private couponService = inject(CouponService);
  private toastService = inject(ToastService);
  private confirm = inject(ConfirmService);

  public coupons = signal<Coupon[]>([]);
  public showModal = signal(false);
  protected readonly couponsLoad = loader();
  protected readonly saving = new Action();
  protected readonly changing = new Action();

  public newCode = '';
  public newType: CreateCouponDto['discountType'] = 'PERCENTAGE';
  public newValue = 50;
  public newMaxUses = 500;
  public newExpiry = '';
  public today = '';

  ngOnInit(): void {
    this.loadCoupons();
  }

  loadCoupons(): void {
    this.couponsLoad.run(this.couponService.getAllCoupons(), (res) => this.coupons.set(res.data));
  }

  openModal(): void {
    this.today = formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
    this.showModal.set(true);
  }

  /** Text key of the reason why customers can no longer redeem the coupon, if there is one. */
  unusable(coupon: Coupon): string | null {
    if (coupon.expiresAt && new Date(coupon.expiresAt) <= new Date()) {
      return 'coupons.status_expired';
    }
    return coupon.timesUsed >= coupon.maxUses ? 'coupons.status_used_up' : null;
  }

  createCoupon(): void {
    if (!this.newCode) {
      this.toastService.warning(this.i18n.t('coupons.code_required'));
      return;
    }
    if (this.newType === 'PERCENTAGE' && this.newValue > 100) {
      this.toastService.warning(this.i18n.t('coupons.percent_max'));
      return;
    }
    const code = this.newCode.toUpperCase();
    const coupon = {
      code,
      discountType: this.newType,
      discountValue: this.newValue,
      maxUses: this.newMaxUses,
      // Usable through the whole day that was picked.
      expiresAt: this.newExpiry ? new Date(`${this.newExpiry}T23:59:59`).toISOString() : undefined,
    };
    this.saving.run(this.couponService.createCoupon(coupon), {
      next: () => {
        this.toastService.success(this.i18n.t('coupons.created', { code }));
        this.showModal.set(false);
        this.newCode = '';
        this.newExpiry = '';
        this.loadCoupons();
      },
      error: (err) =>
        this.toastService.error(err.error?.detail || this.i18n.t('coupons.create_failed')),
    });
  }

  async deleteCoupon(id: string): Promise<void> {
    const question = this.i18n.t('coupons.confirm_delete');
    if (!(await this.confirm.ask(question, this.i18n.t('btn.delete')))) return;
    this.changing.run(this.couponService.deleteCoupon(id), {
      next: () => {
        this.toastService.success(this.i18n.t('coupons.deleted'));
        this.loadCoupons();
      },
      error: (err) =>
        this.toastService.error(err.error?.detail || this.i18n.t('coupons.delete_failed')),
    });
  }
}
