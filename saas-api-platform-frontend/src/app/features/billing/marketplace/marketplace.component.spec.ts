import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { MarketplaceComponent } from './marketplace.component';

const growth = {
  id: 'p-growth',
  code: 'GROWTH',
  name: 'Growth',
  planType: 'TIERED',
  basePrice: 49,
  rateLimitPerMinute: 600,
  usageTiers: [
    { code: 'TIERED_1', label: 'Tier 1', upTo: 1000, unitPriceUsd: 0 },
    { code: 'TIERED_2', label: 'Tier 2', upTo: 10000, unitPriceUsd: 0.005 },
    { code: 'TIERED_3', label: 'Tier 3', upTo: null, unitPriceUsd: 0.003 },
  ],
};
const starter = {
  id: 'p-starter',
  code: 'STARTER',
  name: 'Starter',
  planType: 'FIXED',
  basePrice: 10,
  rateLimitPerMinute: 60,
  usageTiers: [{ code: 'FIXED', label: 'Fixed', upTo: null, unitPriceUsd: 0 }],
};
const half = { code: 'WELCOME50', discountType: 'PERCENTAGE', discountValue: 50 };

function subscription(overrides: object = {}) {
  return {
    id: 's-1',
    status: 'ACTIVE',
    product: growth,
    planType: 'TIERED',
    basePrice: 49,
    rateLimitPerMinute: 600,
    couponCode: null,
    couponDiscountType: null,
    couponDiscountValue: null,
    ...overrides,
  };
}

describe('MarketplaceComponent', () => {
  let fixture: ComponentFixture<MarketplaceComponent>;
  let http: HttpTestingController;
  const confirmed = jest.fn();
  const toast = { success: jest.fn(), failure: jest.fn(), warning: jest.fn() };
  const permissions = new Set<string>();

  beforeEach(() => {
    jest.clearAllMocks();
    permissions.clear();
    permissions.add('billing:manage');
    confirmed.mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [MarketplaceComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { can: (p: string) => permissions.has(p) } },
        { provide: ToastService, useValue: toast },
        { provide: ConfirmService, useValue: { ask: confirmed } },
        {
          provide: TranslationService,
          useValue: {
            t: (key: string, params: object = {}) => [key, ...Object.values(params)].join(' '),
            currentLang: () => 'en',
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MarketplaceComponent);
  });

  afterEach(() => http.verify());

  /** Answers the two requests every load makes. */
  function load(subscriptions: object[]): void {
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/products')).flush({ data: [growth, starter] });
    http.expectOne((r) => r.url.endsWith('/subscriptions/me')).flush({ data: subscriptions });
    fixture.detectChanges();
  }

  function card(name: string): HTMLElement {
    const cards = [...fixture.nativeElement.querySelectorAll('[data-testid=plan]')];
    return cards.find((el) => el.querySelector('h2')?.textContent?.trim() === name);
  }

  function button(name: string, label: string): HTMLButtonElement | undefined {
    return [...card(name).querySelectorAll('button')].find((b) => b.textContent?.includes(label));
  }

  /** Clicks and lets the answer to the question arrive. */
  async function click(name: string, label: string): Promise<void> {
    button(name, label)!.click();
    await Promise.resolve();
  }

  const price = (name: string) =>
    card(name).querySelector('[data-testid=price]')?.textContent?.trim();

  it('orders a plan with the coupon whose price it shows', async () => {
    load([]);
    // No code is given away: until the customer enters one, plans show their full price.
    fixture.componentInstance.applyCoupon();
    expect(toast.warning).toHaveBeenCalledWith('market.coupon_required');
    expect(price('Growth')).toBe('$49.00');

    fixture.componentInstance.couponCode = 'welcome50';
    fixture.componentInstance.applyCoupon();
    http.expectOne((r) => r.url.endsWith('/coupons/validate')).flush({ data: half });
    fixture.detectChanges();
    expect(price('Growth')).toBe('$24.50');

    await click('Growth', 'market.subscribe');
    expect(confirmed.mock.calls[0][0]).toContain('Growth $24.50');
    const order = http.expectOne((r) => r.url.endsWith('/subscriptions/p-growth'));
    expect(order.request.body).toEqual({ couponCode: 'WELCOME50' });

    // A second click while the first is on its way must not send another order.
    fixture.detectChanges();
    expect(button('Growth', 'market.subscribe')!.disabled).toBe(true);
    order.flush({ data: subscription() });
    load([subscription()]);
  });

  it('shows the price a plan was bought at, whatever code is entered later', () => {
    const bought = subscription({
      couponCode: 'WELCOME50',
      couponDiscountType: 'PERCENTAGE',
      couponDiscountValue: 50,
    });
    load([bought]);
    expect(price('Growth')).toBe('$24.50');
    expect(card('Growth').textContent).toContain('market.coupon_in_use WELCOME50');
    expect(price('Starter')).toBe('$10.00');
  });

  it('does not show a new coupon on a plan that was bought without it', () => {
    load([subscription()]);
    fixture.componentInstance.appliedCoupon.set(half as never);
    fixture.detectChanges();
    expect(price('Growth')).toBe('$49.00');
    expect(price('Starter')).toBe('$5.00');
  });

  it('says that another plan replaces the one in use', async () => {
    confirmed.mockResolvedValue(false);
    load([subscription()]);
    await click('Starter', 'market.switch');
    expect(confirmed.mock.calls[0][0]).toContain('market.confirm_switch Growth');
    // Declined: nothing is ordered (http.verify).
  });

  it('cancels a plan after asking, then shows it as available again', async () => {
    load([subscription()]);
    await click('Growth', 'market.cancel_plan');
    expect(confirmed.mock.calls[0][0]).toContain('market.confirm_cancel Growth');
    http.expectOne((r) => r.url.endsWith('/subscriptions/s-1/cancel')).flush({ data: null });
    load([subscription({ status: 'CANCELLED' })]);
    expect(toast.success).toHaveBeenCalledWith('market.cancelled Growth');
    expect(button('Growth', 'market.cancel_plan')).toBeUndefined();
    expect(button('Growth', 'market.subscribe')).toBeDefined();
  });

  it('says why a cancellation failed and lets the user try again', async () => {
    load([subscription()]);
    await click('Growth', 'market.cancel_plan');
    http
      .expectOne((r) => r.url.endsWith('/cancel'))
      .flush({ detail: 'Try later' }, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(toast.failure).toHaveBeenCalledWith(
      expect.objectContaining({ status: 503 }),
      'market.cancel_failed',
    );
    expect(button('Growth', 'market.cancel_plan')!.disabled).toBe(false);
  });

  it('offers neither buying nor cancelling without billing:manage', () => {
    permissions.clear();
    load([subscription()]);
    expect(button('Growth', 'market.cancel_plan')).toBeUndefined();
    expect(button('Starter', 'market.switch')).toBeUndefined();
  });

  it('says what a call costs, on the plan and in the question', async () => {
    confirmed.mockResolvedValue(false);
    load([]);
    const prices = [
      'market.calls_free 1,000',
      'market.calls_up_to 10,000 $0.005',
      'market.calls_beyond $0.003',
    ];
    for (const text of prices) expect(card('Growth').textContent).toContain(text);
    expect(card('Starter').textContent).toContain('market.calls_all');

    await click('Growth', 'market.subscribe');
    for (const text of prices) expect(confirmed.mock.calls[0][0]).toContain(text);
  });

  it('keeps a plan that is not sold any more, so that it can be cancelled', async () => {
    const legacy = { ...starter, id: 'p-old', name: 'Legacy' };
    load([subscription({ product: legacy, planType: 'FIXED', basePrice: 5 })]);
    expect(price('Legacy')).toBe('$5.00');
    expect(card('Legacy').textContent).toContain('market.not_on_sale');
    await click('Legacy', 'market.cancel_plan');
    http.expectOne((r) => r.url.endsWith('/subscriptions/s-1/cancel')).flush({ data: null });
    load([]);
    expect(card('Legacy')).toBeUndefined();
  });

  it('shows the terms a plan was bought at, also after the plan was changed', () => {
    load([subscription({ basePrice: 39, rateLimitPerMinute: 300 })]);
    expect(price('Growth')).toBe('$39.00');
    expect(card('Growth').textContent).toContain('products.req_per_min 300');
  });
});
