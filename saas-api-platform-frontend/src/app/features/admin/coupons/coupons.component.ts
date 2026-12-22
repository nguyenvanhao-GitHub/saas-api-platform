import { formatDate } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CouponService } from '../../../core/services/coupon.service';
import { ToastService } from '../../../core/services/toast.service';
import { Coupon, CreateCouponDto } from '../../../core/models';
import { LocalizedDatePipe } from '../../../core/pipes/localized-date.pipe';
import { TranslationService } from '../../../core/services/translation.service';

@Component({
  selector: 'app-admin-coupons',
  standalone: true,
  imports: [FormsModule, LocalizedDatePipe],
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
          class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20 transition-all"
        >
          {{ i18n.t('coupons.create_btn') }}
        </button>
      </div>

      <!-- Add Coupon Modal -->
      @if (showModal()) {
        <div
          class="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        >
          <div
            class="glass-panel p-6 rounded-2xl border border-slate-700 max-w-lg w-full space-y-4 shadow-2xl"
          >
            <h3 class="text-lg font-bold text-white">{{ i18n.t('coupons.modal_title') }}</h3>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label
                  class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                  >{{ i18n.t('coupons.field_code') }}</label
                >
                <input
                  [(ngModel)]="newCode"
                  placeholder="SUMMER50"
                  class="w-full px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs font-mono uppercase outline-none focus:border-brand-500"
                />
              </div>
              <div>
                <label
                  class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                  >{{ i18n.t('coupons.field_type') }}</label
                >
                <select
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
                  class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                  >{{ i18n.t('coupons.field_value') }}</label
                >
                <input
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
                  class="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2"
                  >{{ i18n.t('coupons.field_max_uses') }}</label
                >
                <input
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
                class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold transition-all"
              >
                {{ i18n.t('coupons.save_btn') }}
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Coupons Table -->
      <div class="glass-panel rounded-2xl border border-slate-800 overflow-hidden shadow-2xl">
        <div class="overflow-x-auto">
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
              @for (c of coupons(); track c) {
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
                      class="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-all"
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
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
})
export class AdminCouponsComponent implements OnInit {
  protected readonly i18n = inject(TranslationService);
  private couponService = inject(CouponService);
  private toastService = inject(ToastService);

  public coupons = signal<Coupon[]>([]);
  public showModal = signal(false);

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
    this.couponService.getAllCoupons().subscribe({
      next: (res) => this.coupons.set(res.data),
    });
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
    this.couponService
      .createCoupon({
        code: this.newCode.toUpperCase(),
        discountType: this.newType,
        discountValue: this.newValue,
        maxUses: this.newMaxUses,
        // Usable through the whole day that was picked.
        expiresAt: this.newExpiry
          ? new Date(`${this.newExpiry}T23:59:59`).toISOString()
          : undefined,
      })
      .subscribe({
        next: () => {
          this.toastService.success(
            this.i18n.t('coupons.created', { code: this.newCode.toUpperCase() }),
          );
          this.showModal.set(false);
          this.newCode = '';
          this.newExpiry = '';
          this.loadCoupons();
        },
        error: (err) =>
          this.toastService.error(err.error?.detail || this.i18n.t('coupons.create_failed')),
      });
  }

  deleteCoupon(id: string): void {
    if (confirm(this.i18n.t('coupons.confirm_delete'))) {
      this.couponService.deleteCoupon(id).subscribe({
        next: () => {
          this.toastService.success(this.i18n.t('coupons.deleted'));
          this.loadCoupons();
        },
        error: (err) =>
          this.toastService.error(err.error?.detail || this.i18n.t('coupons.delete_failed')),
      });
    }
  }
}
