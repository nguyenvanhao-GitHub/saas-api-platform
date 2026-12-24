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
  // What this customer signed up for; the plan itself costs more today.
  basePrice: 49,
  planType: 'METERED',
  product: { name: 'Pro', planType: 'FIXED', basePrice: 99 },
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
const transfer = {
  id: 't-1',
  transactionReference: 'FT26',
  amount: 1371755,
  currency: 'VND',
  status: 'REVIEW_REQUIRED',
  memo: 'thanh toan thang 11',
  bankName: 'Techcombank',
  createdAt: '2026-12-05T03:00:00Z',
  resolvedBy: null,
  organization: null,
  invoice: null,
};

describe('AdminCustomerBillingComponent', () => {
  let fixture: ComponentFixture<AdminCustomerBillingComponent>;
  let http: HttpTestingController;
  const toast = { success: jest.fn(), failure: jest.fn() };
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

  /** Clicks a button and waits until the form shows its values. */
  async function click(label: string): Promise<void> {
    const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
    buttons.find((b) => b.textContent!.trim() === label)!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function type(name: string, value: string): void {
    const field = fixture.nativeElement.querySelector(`[name=${name}]`);
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }
  const submit = () => fixture.nativeElement.querySelector('[role=dialog] [type=submit]').click();

  it('finds a customer, and keeps looking for them in the other list', async () => {
    answer(request('subscriptions'), [plan]);
    await fixture.whenStable();
    type('search', ' acme ');
    await click('admin.search_btn');
    const found = request('subscriptions');
    expect(found.request.params.get('search')).toBe('acme');
    answer(found, [plan]);
    await click('admin.tab_invoices');
    const invoices = request('invoices');
    expect(invoices.request.params.get('search')).toBe('acme');
    answer(invoices, []);
  });

  it('cancels an unpaid invoice only with a reason for the customer', async () => {
    answer(request('subscriptions'), []);
    await click('admin.tab_invoices');
    answer(request('invoices'), [invoice]);
    await click('admin.cancel_invoice');
    submit();
    http.expectNone((r) => r.method === 'POST');

    type('reason', 'Billed twice');
    submit();
    const sent = http.expectOne((r) => r.url.endsWith('/invoices/i-1/cancel'));
    expect(sent.request.body).toEqual({ reason: 'Billed twice' });
    sent.flush({ data: { ...invoice, status: 'CANCELLED', cancelReason: 'Billed twice' } });
    fixture.detectChanges();
    const rows = fixture.nativeElement.querySelector('tbody').textContent;
    expect(rows).toContain('invoice_status.CANCELLED');
    expect(rows).not.toContain('admin.cancel_invoice');
  });

  it('decides about money that matches no invoice', async () => {
    answer(request('subscriptions'), []);
    await click('admin.tab_payments');
    const open = http.expectOne((r) => r.url.endsWith('/payments/admin'));
    expect(open.request.params.get('view')).toBe('OPEN');
    const rows = answer(open, [transfer]);
    for (const text of ['FT26', 'thanh toan thang 11', 'payment_status.REVIEW_REQUIRED'])
      expect(rows).toContain(text);

    await click('pay.resolve');
    submit();
    // The bank named no invoice, so somebody has to.
    http.expectNone((r) => r.method === 'POST');
    type('invoiceNumber', 'inv-1');
    submit();
    const sent = http.expectOne((r) => r.url.endsWith('/payments/admin/t-1/resolve'));
    expect(sent.request.body).toEqual({ action: 'APPLY', invoiceNumber: 'INV-1' });
    sent.flush({ data: { ...transfer, status: 'APPLIED' } });
    expect(
      answer(
        http.expectOne((r) => r.url.endsWith('/payments/admin')),
        [],
      ),
    ).toContain('pay.none_open');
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
