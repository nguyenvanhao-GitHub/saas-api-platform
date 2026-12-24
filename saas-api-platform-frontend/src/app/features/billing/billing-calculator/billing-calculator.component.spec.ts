import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslationService } from '../../../core/services/translation.service';
import { BillingCalculatorComponent } from './billing-calculator.component';

const quote = {
  subtotalUsd: 109,
  discountUsd: 0,
  vatUsd: 10.9,
  totalUsd: 119.9,
  totalVnd: 3051455,
  appliedCouponCode: null,
  tierBreakdown: [
    { code: 'TIERED_2', tier: 'Tier 2', calls: 9000, unitPriceUsd: 0.005, amountUsd: 45 },
    { code: 'NEW_ONE', tier: 'Tier 9', calls: 1, unitPriceUsd: 0, amountUsd: 0 },
  ],
};
const t = (key: string, params: object = {}) =>
  key === 'tier.TIERED_2' ? 'Second step' : [key, ...Object.values(params)].join(' ');

describe('BillingCalculatorComponent', () => {
  let fixture: ComponentFixture<BillingCalculatorComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [BillingCalculatorComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TranslationService, useValue: { t, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BillingCalculatorComponent);
    fixture.detectChanges();
  });
  afterEach(() => http.verify());

  function answer(data: object): { sent: unknown; text: string } {
    const request = http.expectOne((r) => r.url.endsWith('/billing/quote'));
    request.flush({ data });
    fixture.detectChanges();
    return { sent: request.request.body, text: fixture.nativeElement.textContent };
  }

  it('names each step in the language of the console, else as the API does', () => {
    const { text } = answer(quote);
    expect(text).toContain('Second step');
    expect(text).toContain('$0.005');
    expect(text).toContain('Tier 9');
    expect(text).toContain('3,051,455 VND');
  });

  it('says so when a coupon takes nothing off', () => {
    expect(answer(quote).text).not.toContain('calc.coupon_unusable');
    fixture.componentInstance.couponCode = ' old10 ';
    fixture.componentInstance.recalculate();
    expect(answer(quote).text).toContain('calc.coupon_unusable OLD10');

    fixture.componentInstance.recalculate();
    const applied = answer({ ...quote, appliedCouponCode: 'OLD10' });
    expect(applied.text).not.toContain('calc.coupon_unusable');
  });

  it('asks only for what the API accepts: whole calls, nothing below zero', () => {
    answer(quote);
    fixture.componentInstance.requestsUsed = 1500.7;
    fixture.componentInstance.basePriceUsd = null;
    fixture.componentInstance.recalculate();
    expect(answer(quote).sent).toMatchObject({ requestsUsed: 1500, basePriceUsd: 0 });
  });
});
