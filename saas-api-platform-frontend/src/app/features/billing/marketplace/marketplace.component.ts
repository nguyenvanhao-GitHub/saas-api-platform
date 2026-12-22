import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, formatCurrency } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, Observable } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ProductService } from '../../../core/services/product.service';
import { SubscriptionService } from '../../../core/services/subscription.service';
import { CouponService } from '../../../core/services/coupon.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { Coupon, Product, Subscription } from '../../../core/models';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import { ConfirmService } from '../../../core/services/confirm.service';
import { loader } from '../../../core/utils/loader';
import { Action } from '../../../core/utils/action';

type Discount = Pick<Coupon, 'code' | 'discountType' | 'discountValue'>;

@Component({
  selector: 'app-marketplace',
  standalone: true,
  imports: [CommonModule, FormsModule, LoadStateComponent],
  template: `
    <div class="space-y-8">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">{{ i18n.t('market.title') }}</h1>
        <p class="text-sm text-slate-400 mt-1">{{ i18n.t('market.subtitle') }}</p>
      </div>

      <!-- Promo Code Banner -->
      <div
        class="glass-panel p-5 rounded-2xl border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4"
      >
        <div class="flex items-center gap-3">
          <div
            class="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center font-bold shrink-0"
          >
            🎟️
          </div>
          <div>
            <h4 class="text-sm font-bold text-white">{{ i18n.t('market.coupon_title') }}</h4>
            <p class="text-xs text-slate-400">{{ i18n.t('market.coupon_hint') }}</p>
          </div>
        </div>

        <div class="flex items-center gap-2 w-full sm:w-auto">
          <input
            [(ngModel)]="couponCode"
            [placeholder]="i18n.t('market.promo_placeholder')"
            [attr.aria-label]="i18n.t('market.coupon_title')"
            class="px-4 py-2 rounded-xl bg-slate-900/90 border border-slate-800 text-white text-xs font-mono uppercase outline-none focus:border-brand-500 w-full sm:w-48"
          />
          <button
            (click)="applyCoupon()"
            [disabled]="checking.busy()"
            class="disabled:opacity-50 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold shrink-0 transition-all"
          >
            {{ i18n.t('market.apply') }}
          </button>
        </div>
      </div>

      @if (appliedCoupon()) {
        <div
          class="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium flex items-center justify-between"
        >
          <span>{{
            i18n.t('market.coupon_applied', {
              code: appliedCoupon()?.code ?? '',
              discount: discountLabel(appliedCoupon()),
            })
          }}</span>
          <button
            (click)="appliedCoupon.set(null)"
            class="text-xs text-slate-400 hover:text-white underline"
          >
            {{ i18n.t('btn.cancel') }}
          </button>
        </div>
      }

      <!-- Products Grid -->
      <app-load-state [of]="plansLoad" (retry)="loadData()">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          @for (product of products(); track product.id) {
            <div
              class="glass-panel p-6 rounded-2xl border flex flex-col justify-between relative transition-all"
              [class.border-brand-500]="product.code === 'PRO_METERED'"
              [class.border-slate-800]="product.code !== 'PRO_METERED'"
            >
              @if (product.code === 'PRO_METERED') {
                <div
                  class="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-brand-500 text-[10px] font-bold text-white uppercase tracking-wider shadow-md"
                >
                  {{ i18n.t('market.popular') }}
                </div>
              }
              <div class="space-y-4">
                <div>
                  <span
                    class="text-xs font-mono font-semibold text-brand-400 block uppercase tracking-wider"
                    >{{ i18n.t('plan.' + product.planType) }}</span
                  >
                  <h3 class="text-xl font-bold text-white mt-1">{{ product.name }}</h3>
                  <p class="text-xs text-slate-400 mt-1 min-h-[36px]">{{ product.description }}</p>
                </div>
                <!-- Price Display -->
                <div class="pt-4 border-t border-slate-800">
                  <div class="flex items-baseline gap-1">
                    <span class="text-3xl font-extrabold text-white">
                      {{ finalPrice(product) | currency: 'USD' }}
                    </span>
                    <span class="text-xs text-slate-400">{{ i18n.t('market.per_month') }}</span>
                  </div>
                  @if (discountOf(product); as discount) {
                    <span class="text-xs text-slate-400 line-through">
                      {{
                        i18n.t('market.original_price', {
                          price: (product.basePrice | currency: 'USD') ?? '',
                        })
                      }}
                    </span>
                    @if (subscriptionOf(product.id)) {
                      <span class="block text-xs text-emerald-400 mt-1">
                        {{ i18n.t('market.coupon_in_use', { code: discount.code }) }}
                      </span>
                    }
                  }
                </div>
                <!-- Features List -->
                <ul class="space-y-2.5 text-xs text-slate-300 pt-2">
                  <li class="flex items-center gap-2">
                    <svg
                      class="w-4 h-4 text-emerald-400 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                    <span
                      >{{ i18n.t('market.limit') }}
                      <strong>{{
                        i18n.t('products.req_per_min', { n: product.rateLimitPerMinute })
                      }}</strong></span
                    >
                  </li>
                  <li class="flex items-center gap-2">
                    <svg
                      class="w-4 h-4 text-emerald-400 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                    <span
                      >{{ i18n.t('market.plan_type') }}
                      <strong>{{ i18n.t('plan.' + product.planType) }}</strong></span
                    >
                  </li>
                  <li class="flex items-center gap-2">
                    <svg
                      class="w-4 h-4 text-emerald-400 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                    <span>{{ i18n.t('market.feature_invoices') }}</span>
                  </li>
                  <li class="flex items-center gap-2">
                    <svg
                      class="w-4 h-4 text-emerald-400 shrink-0"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                    <span>{{ i18n.t('market.feature_webhooks') }}</span>
                  </li>
                </ul>
              </div>
              <div class="pt-6">
                @if (!subscriptionOf(product.id) && auth.can('billing:manage')) {
                  <button
                    (click)="subscribeProduct(product)"
                    [disabled]="ordering.busy()"
                    class="w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs transition-all shadow-lg shadow-brand-500/20 disabled:opacity-60"
                  >
                    {{ i18n.t('market.subscribe') }}
                  </button>
                }
                @if (subscriptionOf(product.id); as subscription) {
                  <button
                    disabled
                    class="w-full py-2.5 px-4 rounded-xl bg-emerald-500/20 text-emerald-400 font-semibold text-xs border border-emerald-500/30 cursor-not-allowed"
                  >
                    {{ i18n.t('market.active_now') }}
                  </button>
                  @if (auth.can('billing:manage')) {
                    <button
                      (click)="cancelPlan(subscription)"
                      [disabled]="ordering.busy()"
                      class="w-full mt-2 py-2 px-4 rounded-xl text-rose-300 hover:text-rose-200 hover:bg-rose-500/10 font-semibold text-xs transition-all disabled:opacity-60"
                    >
                      {{ i18n.t('market.cancel_plan') }}
                    </button>
                  }
                }
              </div>
            </div>
          } @empty {
            <p class="md:col-span-3 py-10 text-center text-sm text-slate-400">
              {{ i18n.t('market.empty') }}
            </p>
          }
        </div>
      </app-load-state>
    </div>
  `,
})
export class MarketplaceComponent implements OnInit {
  public auth = inject(AuthService);
  private productService = inject(ProductService);
  private subscriptionService = inject(SubscriptionService);
  private couponService = inject(CouponService);
  private toastService = inject(ToastService);
  private confirm = inject(ConfirmService);
  public i18n = inject(TranslationService);

  public products = signal<Product[]>([]);
  public mySubscriptions = signal<Subscription[]>([]);
  public couponCode = '';
  public appliedCoupon = signal<Coupon | null>(null);
  protected readonly plansLoad = loader();
  protected readonly checking = new Action();
  /** A purchase or cancellation on its way; a second click must wait for it. */
  protected readonly ordering = new Action();

  ngOnInit(): void {
    this.loadData();
  }

  /** Both or nothing: a plan shown without its subscription would be sold a second time. */
  loadData(): void {
    const page$ = forkJoin([
      this.productService.getAllProducts(),
      this.subscriptionService.getMySubscriptions(),
    ]);
    this.plansLoad.run(page$, ([products, subscriptions]) => {
      this.products.set(products.data);
      this.mySubscriptions.set(subscriptions.data);
    });
  }

  subscriptionOf(productId: string): Subscription | undefined {
    return this.mySubscriptions().find((s) => s.product.id === productId && s.status === 'ACTIVE');
  }

  /** What a plan is sold with: the coupon it was bought with, or the code entered for a new one. */
  discountOf(product: Product): Discount | null {
    const subscription = this.subscriptionOf(product.id);
    if (!subscription) return this.appliedCoupon();
    const { couponCode, couponDiscountType, couponDiscountValue } = subscription;
    if (!couponCode || !couponDiscountType || couponDiscountValue === null) return null;
    return {
      code: couponCode,
      discountType: couponDiscountType,
      discountValue: couponDiscountValue,
    };
  }

  applyCoupon(): void {
    if (!this.couponCode.trim()) {
      this.toastService.warning(this.i18n.t('market.coupon_required'));
      return;
    }
    this.checking.run(this.couponService.validateCoupon(this.couponCode.trim(), 100), {
      next: (res) => {
        this.appliedCoupon.set(res.data);
        this.toastService.success(
          this.i18n.t('market.coupon_ok', {
            code: res.data.code,
            discount: this.discountLabel(res.data),
          }),
        );
      },
      error: (err) =>
        this.toastService.error(err.error?.message || this.i18n.t('market.coupon_invalid')),
    });
  }

  /** "20%" for a percentage coupon, "$5" for a fixed amount. */
  discountLabel(coupon: Coupon | null): string {
    if (!coupon) return '';
    return coupon.discountType === 'PERCENTAGE'
      ? `${coupon.discountValue}%`
      : `$${coupon.discountValue}`;
  }

  finalPrice(product: Product): number {
    const discount = this.discountOf(product);
    if (!discount) return product.basePrice;
    const price =
      discount.discountType === 'PERCENTAGE'
        ? product.basePrice * (1 - discount.discountValue / 100)
        : product.basePrice - discount.discountValue;
    return Math.max(0, price);
  }

  async subscribeProduct(product: Product): Promise<void> {
    const question = [
      this.i18n.t('market.confirm_subscribe', {
        name: product.name,
        price: formatCurrency(this.finalPrice(product), 'en-US', '$', 'USD'),
      }),
    ];
    const current = this.mySubscriptions().filter((s) => s.status === 'ACTIVE');
    if (current.length) {
      const names = current.map((s) => s.product.name).join(', ');
      question.push(this.i18n.t('market.confirm_additional', { current: names }));
    }
    const agreed = await this.confirm.ask(
      question.join('\n\n'),
      this.i18n.t('market.subscribe'),
      false,
    );
    if (!agreed) return;
    // The price shown includes the coupon, so the order must carry it.
    this.submit(
      this.subscriptionService.subscribe(product.id, this.appliedCoupon()?.code),
      this.i18n.t('market.subscribed', { name: product.name }),
      'market.subscribe_failed',
    );
  }

  async cancelPlan(subscription: Subscription): Promise<void> {
    const { name } = subscription.product;
    const question = this.i18n.t('market.confirm_cancel', { name });
    if (!(await this.confirm.ask(question, this.i18n.t('market.cancel_plan')))) return;
    this.submit(
      this.subscriptionService.cancelSubscription(subscription.id),
      this.i18n.t('market.cancelled', { name }),
      'market.cancel_failed',
    );
  }

  private submit(request: Observable<unknown>, done: string, failed: string): void {
    this.ordering.run(request, {
      next: () => {
        this.toastService.success(done);
        this.loadData();
      },
      error: (err) => this.toastService.error(err.error?.message || this.i18n.t(failed)),
    });
  }
}
