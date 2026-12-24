import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AdminCouponsComponent } from './coupons.component';

const coupon = {
  id: 'c-1',
  code: 'SUMMER',
  discountType: 'PERCENTAGE',
  discountValue: 20,
  maxUses: 10,
  timesUsed: 0,
  expiresAt: null,
  status: 'ACTIVE',
};

describe('AdminCouponsComponent', () => {
  let fixture: ComponentFixture<AdminCouponsComponent>;
  let http: HttpTestingController;
  const toast = { success: jest.fn(), failure: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [AdminCouponsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { t: (k: string) => k, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminCouponsComponent);
  });

  afterEach(() => http.verify());

  function load(coupons: object[]): string[] {
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/coupons')).flush({ data: coupons });
    fixture.detectChanges();
    return [...fixture.nativeElement.querySelectorAll('tbody tr')].map((tr) => tr.textContent);
  }

  it('shows which coupons can no longer be redeemed, and why', () => {
    const [open, expired, used] = load([
      coupon,
      { ...coupon, expiresAt: '2020-01-01T00:00:00Z' },
      { ...coupon, timesUsed: 10 },
    ]);
    expect(open).toContain('coupons.status_active');
    expect(open).toContain('coupons.no_expiry');
    expect(expired).toContain('coupons.status_expired');
    expect(expired).toMatch(/Jan 1, 2020|Dec 31, 2019/);
    expect(used).toContain('coupons.status_used_up');
  });

  it('sends the expiry as the end of the day picked, and no expiry when none is', () => {
    load([]);
    const page = fixture.componentInstance;
    page.newCode = 'tet';
    page.newExpiry = '2099-02-10';
    page.createCoupon();
    const dated = http.expectOne((r) => r.method === 'POST');
    expect(dated.request.body).toMatchObject({
      code: 'TET',
      expiresAt: new Date(2099, 1, 10, 23, 59, 59).toISOString(),
    });
    dated.flush({ data: coupon });
    load([coupon]);

    page.newCode = 'open';
    page.createCoupon();
    const open = http.expectOne((r) => r.method === 'POST');
    expect(open.request.body.expiresAt).toBeUndefined();
  });

  it('refuses to give away more than the price', async () => {
    load([]);
    const page = fixture.componentInstance;
    page.openModal();
    page.newCode = 'FREE';
    page.newValue = 150;
    const show = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const save = () => fixture.nativeElement.querySelector('[type=submit]').click();
    await show();
    save();
    http.expectNone((r) => r.method === 'POST');
    // $150 off is fine: the price stops at zero.
    page.newType = 'FIXED_AMOUNT';
    await show();
    save();
    http.expectOne((r) => r.method === 'POST');
  });
});
