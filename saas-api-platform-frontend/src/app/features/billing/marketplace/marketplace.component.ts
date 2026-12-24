import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, Observable } from 'rxjs';
import { LoadStateComponent } from '../../../core/components/load-state.component';
import {
  Coupon,
  CouponCheck,
  PlanType,
  Product,
  Subscription,
  UsageTier,
} from '../../../core/models';
import { localMoney, localNumber, MoneyPipe } from '../../../core/pipes/localized-number.pipe';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { CouponService } from '../../../core/services/coupon.service';
import { ProductService } from '../../../core/services/product.service';
import { SubscriptionService } from '../../../core/services/subscription.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { Action } from '../../../core/utils/action';
import { loader } from '../../../core/utils/loader';

type Discount = Pick<Coupon, 'code' | 'discountType' | 'discountValue'>;

/** One plan: with the terms it was bought at while it is in use, else with those on sale. */
interface PlanCard {
  product: Subscription['product'];
  /** The plan the organization is on. */
  subscription?: Subscription;
  onSale: boolean;
  planType: PlanType;
  basePrice: number;
  rateLimitPerMinute: number;
  discount: Discount | null;
}

@Component({
  selector: 'app-marketplace',
  standalone: true,
  imports: [FormsModule, LoadStateComponent, MoneyPipe],
  template: `
    <div class="space-y-8">
      <div>
        <h1 class="text-2xl font-bold text-white tracking-tight">{{ i18n.t('market.title') }}</h1>
        <p class="text-sm text-slate-400 mt-1">{{ i18n.t('market.subtitle') }}</p>
      </div>

      <!-- Coupon -->
      <form
        (ngSubmit)="applyCoupon()"
        class="glass-panel p-5 rounded-2xl border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4"
      >
        <div class="flex items-center gap-3">
          <div
            aria-hidden="true"
            class="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center font-bold shrink-0"
          >
            🎟️
          </div>
          <div>
            <h2 class="text-sm font-bold text-white">{{ i18n.t('market.coupon_title') }}</h2>
            <p class="text-xs text-slate-400">{{ i18n.t('market.coupon_hint') }}</p>
          </div>
        </div>

        <div class="flex items-center gap-2 w-full sm:w-auto">
          <input
            name="coupon"
            [(ngModel)]="couponCode"
            autocomplete="off"
            maxlength="32"
            [placeholder]="i18n.t('market.promo_placeholder')"
            [attr.aria-label]="i18n.t('market.coupon_title')"
            class="px-4 py-2 rounded-xl bg-slate-900/90 border border-slate-800 text-white text-xs font-mono uppercase outline-none focus:border-brand-500 w-full sm:w-48"
          />
          <button
            type="submit"
            [disabled]="checking.busy()"
            class="disabled:opacity-50 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold shrink-0 transition-all"
          >
            {{ i18n.t('market.apply') }}
          </button>
        </div>
      </form>

      @if (appliedCoupon(); as coupon) {
        <div
          class="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium flex items-center justify-between"
        >
          <span>{{
            i18n.t('market.coupon_applied', { code: coupon.code, discount: discountLabel(coupon) })
          }}</span>
          <button
            type="button"
            (click)="appliedCoupon.set(null)"
            class="text-xs text-slate-400 hover:text-white underline"
          >
            {{ i18n.t('btn.cancel') }}
          </button>
        </div>
      }

      <app-load-state [of]="plansLoad" (retry)="loadData()">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          @for (card of cards(); track card.product.id) {
            <div
              data-testid="plan"
              class="glass-panel p-6 rounded-2xl border flex flex-col justify-between"
              [attr.aria-current]="card.product.code === plan() || null"
              [class]="
                card.product.code === plan()
                  ? 'border-brand-500'
                  : card.subscription
                    ? 'border-emerald-500/40'
                    : 'border-slate-800'
              "
            >
              <div class="space-y-4">
                @if (card.product.code === plan()) {
                  <p class="text-xs font-semibold text-brand-300">{{ i18n.t('market.chosen') }}</p>
                }
                <div>
                  <span
                    class="text-xs font-mono font-semibold text-brand-400 block uppercase tracking-wider"
                    >{{ i18n.t('plan.' + card.planType) }}</span
                  >
                  <h2 class="text-xl font-bold text-white mt-1">{{ card.product.name }}</h2>
                  <p class="text-xs text-slate-400 mt-1 min-h-[36px]">
                    {{ card.product.description }}
                  </p>
                </div>

                <div class="pt-4 border-t border-slate-800">
                  <div class="flex items-baseline gap-1">
                    <span data-testid="price" class="text-3xl font-extrabold text-white">
                      {{ finalPrice(card) | appMoney }}
                    </span>
                    <span class="text-xs text-slate-400">{{ i18n.t('market.per_month') }}</span>
                  </div>
                  @if (card.discount; as discount) {
                    <span class="text-xs text-slate-400 line-through">
                      {{
                        i18n.t('market.original_price', {
                          price: (card.basePrice | appMoney) ?? '',
                        })
                      }}
                    </span>
                    @if (card.subscription) {
                      <span class="block text-xs text-emerald-400 mt-1">
                        {{ i18n.t('market.coupon_in_use', { code: discount.code }) }}
                      </span>
                    }
                  }
                  @if (!card.onSale) {
                    <p class="text-xs text-amber-300 mt-2">{{ i18n.t('market.not_on_sale') }}</p>
                  }
                </div>

                <ul class="space-y-2.5 text-xs text-slate-300 pt-2">
                  @for (feature of features(card); track feature) {
                    <li class="flex items-start gap-2">
                      <svg
                        aria-hidden="true"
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
                      <span>{{ feature }}</span>
                    </li>
                  }
                </ul>
              </div>

              <div class="pt-6">
                @if (card.subscription; as subscription) {
                  <p
                    class="w-full py-2.5 px-4 rounded-xl bg-emerald-500/20 text-emerald-400 text-center font-semibold text-xs border border-emerald-500/30"
                  >
                    {{ i18n.t('market.active_now') }}
                  </p>
                  @if (auth.can('billing:manage')) {
                    <button
                      type="button"
                      (click)="cancelPlan(subscription)"
                      [disabled]="ordering.busy()"
                      class="w-full mt-2 py-2 px-4 rounded-xl text-rose-300 hover:text-rose-200 hover:bg-rose-500/10 font-semibold text-xs transition-all disabled:opacity-60"
                    >
                      {{ i18n.t('market.cancel_plan') }}
                    </button>
                  }
                } @else if (auth.can('billing:manage')) {
                  <button
                    type="button"
                    (click)="subscribe(card)"
                    [disabled]="ordering.busy()"
                    class="w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs transition-all shadow-lg shadow-brand-500/20 disabled:opacity-60"
                  >
                    {{ i18n.t(buyLabel()) }}
                  </button>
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
  protected readonly auth = inject(AuthService);
  protected readonly i18n = inject(TranslationService);
  private readonly productService = inject(ProductService);
  private readonly subscriptionService = inject(SubscriptionService);
  private readonly couponService = inject(CouponService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** Code of the plan somebody chose on the public site, from "?plan=". */
  readonly plan = input<string>();
  private readonly products = signal<Product[]>([]);
  private readonly held = signal<Subscription[]>([]);
  couponCode = '';
  readonly appliedCoupon = signal<CouponCheck | null>(null);
  protected readonly plansLoad = loader();
  protected readonly checking = new Action();
  /** A purchase or cancellation on its way; a second click must wait for it. */
  protected readonly ordering = new Action();

  /** A plan in use stays on the page after it was taken off sale: it can still be cancelled. */
  protected readonly cards = computed((): PlanCard[] => {
    const products = this.products();
    const withdrawn = this.held().filter(
      ({ product }) => !products.some(({ id }) => id === product.id),
    );
    return [
      ...withdrawn.map((subscription) => this.card(subscription.product, subscription, false)),
      ...products.map((product) => {
        const subscription = this.held().find((held) => held.product.id === product.id);
        return this.card(product, subscription, true);
      }),
    ];
  });

  protected readonly buyLabel = computed(() =>
    this.held().length ? 'market.switch' : 'market.subscribe',
  );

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
      this.held.set(subscriptions.data.filter((s) => s.status === 'ACTIVE'));
      afterNextRender(
        () => this.host.nativeElement.querySelector('[aria-current]')?.scrollIntoView?.(),
        { injector: this.injector },
      );
    });
  }

  private card(
    product: PlanCard['product'],
    subscription: Subscription | undefined,
    onSale: boolean,
  ): PlanCard {
    const { planType, basePrice, rateLimitPerMinute } = subscription ?? product;
    const discount = subscription ? this.discountOf(subscription) : this.appliedCoupon();
    return { product, subscription, onSale, planType, basePrice, rateLimitPerMinute, discount };
  }

  /** The coupon a plan was bought with. */
  private discountOf(subscription: Subscription): Discount | null {
    const { couponCode, couponDiscountType, couponDiscountValue } = subscription;
    if (!couponCode || !couponDiscountType || couponDiscountValue === null) return null;
    return {
      code: couponCode,
      discountType: couponDiscountType,
      discountValue: couponDiscountValue,
    };
  }

  protected features(card: PlanCard): string[] {
    const limit = this.i18n.t('products.req_per_min', {
      n: localNumber(card.rateLimitPerMinute, this.i18n.currentLang()),
    });
    return [
      `${this.i18n.t('market.limit')} ${limit}`,
      ...this.callPrices(card.planType),
      this.i18n.t('market.feature_invoices'),
      this.i18n.t('market.feature_webhooks'),
    ];
  }

  /** What calls cost on such a plan. Every plan of one type has the same prices. */
  private callPrices(planType: PlanType): string[] {
    const tiers = this.products().find((p) => p.planType === planType)?.usageTiers ?? [];
    return tiers.map((tier) => this.callPrice(tier));
  }

  private callPrice({ upTo, unitPriceUsd }: UsageTier): string {
    const lang = this.i18n.currentLang();
    const price = localMoney(unitPriceUsd, lang, 'USD', 4);
    if (upTo === null) {
      return unitPriceUsd === 0
        ? this.i18n.t('market.calls_all')
        : this.i18n.t('market.calls_beyond', { price });
    }
    const n = localNumber(upTo, lang);
    return unitPriceUsd === 0
      ? this.i18n.t('market.calls_free', { n })
      : this.i18n.t('market.calls_up_to', { n, price });
  }

  applyCoupon(): void {
    const code = this.couponCode.trim();
    if (!code) {
      this.toast.warning(this.i18n.t('market.coupon_required'));
      return;
    }
    // The terms of the coupon are what counts here, not the price they are tried on.
    this.checking.run(this.couponService.validateCoupon(code, 100), {
      next: ({ data }) => {
        this.appliedCoupon.set(data);
        this.toast.success(
          this.i18n.t('market.coupon_ok', { code: data.code, discount: this.discountLabel(data) }),
        );
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t('market.coupon_invalid')),
    });
  }

  /** "20%" for a percentage coupon, "$5.00" for a fixed amount. */
  protected discountLabel({ discountType, discountValue }: Discount): string {
    const lang = this.i18n.currentLang();
    return discountType === 'PERCENTAGE'
      ? `${localNumber(discountValue, lang)}%`
      : localMoney(discountValue, lang);
  }

  protected finalPrice({ basePrice, discount }: PlanCard): number {
    if (!discount) return basePrice;
    const price =
      discount.discountType === 'PERCENTAGE'
        ? basePrice * (1 - discount.discountValue / 100)
        : basePrice - discount.discountValue;
    return Math.max(0, price);
  }

  async subscribe(card: PlanCard): Promise<void> {
    const { id, name } = card.product;
    const question = [
      this.i18n.t('market.confirm_subscribe', {
        name,
        price: localMoney(this.finalPrice(card), this.i18n.currentLang()),
      }),
      this.callPrices(card.planType).join('\n'),
    ];
    const current = this.held().map((s) => s.product.name);
    if (current.length) {
      question.push(this.i18n.t('market.confirm_switch', { current: current.join(', ') }));
    }
    const agreed = await this.confirm.ask(
      question.filter(Boolean).join('\n\n'),
      this.i18n.t(this.buyLabel()),
      false,
    );
    if (!agreed) return;
    // The price shown includes the coupon, so the order must carry it.
    this.submit(
      this.subscriptionService.subscribe(id, this.appliedCoupon()?.code),
      this.i18n.t('market.subscribed', { name }),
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
        this.toast.success(done);
        this.loadData();
      },
      error: (error: unknown) => this.toast.failure(error, this.i18n.t(failed)),
    });
  }
}
