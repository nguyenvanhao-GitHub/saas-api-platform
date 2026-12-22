import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AdminCustomerBillingComponent } from './customer-billing.component';

const customer = {
  organization: { id: 'o-1', name: 'Acme', slug: 'acme' },
  user: { id: 'u-1', email: 'buyer@acme.test', fullName: 'Buyer' },
  createdAt: '2026-12-01T00:00:00Z',
};
const plan = {
  ...customer,
  id: 's-1',
  status: 'CANCELLED',
  cancelledAt: '2026-12-10T00:00:00Z',
  couponCode: 'TET',
  product: { name: 'Pro', planType: 'METERED', basePrice: 49 },
};
const invoice = {
  ...customer,
  id: 'i-1',
  invoiceNumber: 'INV-1',
  status: 'PENDING',
  amount: 53.9,
  amountVnd: 1371755,
  periodStart: '2026-11-01T00:00:00Z',
};

describe('AdminCustomerBillingComponent', () => {
  let fixture: ComponentFixture<AdminCustomerBillingComponent>;
  let http: HttpTestingController;
  const toast = { success: jest.fn(), error: jest.fn() };
  const t = (key: string, params?: object) => key + (params ? JSON.stringify(params) : '');

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [AdminCustomerBillingComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { t, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminCustomerBillingComponent);
    fixture.detectChanges();
  });
  afterEach(() => http.verify());

  const request = (list: string) => http.expectOne((r) => r.url.endsWith(`/${list}/admin`));
  function answer(sent: TestRequest, content: object[], totalElements = content.length): string {
    sent.flush({ data: { content, totalElements, totalPages: Math.ceil(totalElements / 10) } });
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('tbody').textContent;
  }

  it('shows whose plan it is, with its coupon and cancellation date', () => {
    const rows = answer(request('subscriptions'), [plan]);
    for (const text of ['Acme', 'buyer@acme.test', 'Pro', 'plan.METERED', '$49.00', 'TET'])
      expect(rows).toContain(text);
    expect(rows).toContain('plan_status.CANCELLED');
    expect(rows).toContain('Dec 10, 2026');
  });

  it('shows invoices with the month they bill, and filters them by status', () => {
    answer(request('subscriptions'), [plan]);
    fixture.componentInstance.open('invoices');
    const rows = answer(request('invoices'), [invoice]);
    for (const text of [
      'INV-1',
      'Acme',
      '2026-11',
      '$53.90',
      '1,371,755',
      'invoice_status.PENDING',
    ])
      expect(rows).toContain(text);
    expect(rows).not.toContain('Pro');

    fixture.componentInstance.filter('PAID');
    const filtered = request('invoices');
    expect(filtered.request.params.get('status')).toBe('PAID');
    expect(filtered.request.params.get('page')).toBe('0');
    expect(answer(filtered, [])).toContain('admin.no_invoices');
  });

  it('ignores a slow answer for a list that is no longer open', () => {
    const slow = request('subscriptions');
    fixture.componentInstance.open('invoices');
    answer(request('invoices'), [invoice], 25);
    expect(slow.cancelled).toBe(true);
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('INV-1');
    expect(fixture.componentInstance.total()).toBe(25);
  });

  it('says so when the list cannot be loaded', () => {
    request('subscriptions').flush({}, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    const failure = fixture.nativeElement.querySelector('[data-testid=load-failed]');
    expect(fixture.nativeElement.textContent).not.toContain('admin.no_plans');
    failure.querySelector('button').click();
    expect(answer(request('subscriptions'), [plan])).toContain('Acme');
  });
});
