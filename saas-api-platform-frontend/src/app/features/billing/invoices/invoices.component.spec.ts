import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { InvoicesComponent } from './invoices.component';

const line = {
  subscriptionId: 's-1',
  product: 'Growth',
  planType: 'TIERED',
  from: '2026-11-16T00:00:00.000Z',
  to: '2026-12-01T00:00:00.000Z',
  share: 0.5,
  units: 3000,
  basePrice: '49.00',
  subtotal: 34.5,
  couponCode: 'TET',
  discount: 3.45,
  tiers: [
    { code: 'TIERED_1', tier: 'Tier 1', calls: 1000, unitPriceUsd: 0, amountUsd: 0 },
    { code: 'TIERED_2', tier: 'Tier 2', calls: 2000, unitPriceUsd: 0.005, amountUsd: 10 },
    { code: 'TIERED_3', tier: 'Tier 3', calls: 0, unitPriceUsd: 0.003, amountUsd: 0 },
  ],
};
const invoice = {
  id: 'i-1',
  invoiceNumber: 'INV-1',
  periodStart: '2026-11-01T00:00:00.000Z',
  createdAt: '2026-12-01T00:20:00.000Z',
  amount: 34.16,
  amountVnd: 869372,
  status: 'PENDING',
  cancelReason: null,
  breakdown: { items: [line], vat: 0.1 },
};
const estimate = {
  periodStart: '2026-12-01T00:00:00.000Z',
  billableRequests: 1234,
  items: [{ ...line, share: 1, discount: 0, subtotal: 59 }],
  vat: 0.1,
  amountUsd: 64.9,
  amountVnd: 1651705,
};
const live = { enabled: true, sandbox: false, canIssue: true, automatic: true };
const t = (key: string, params: object = {}) => [key, ...Object.values(params)].join(' ');

describe('InvoicesComponent', () => {
  let fixture: ComponentFixture<InvoicesComponent>;
  let http: HttpTestingController;
  const toast = { success: jest.fn(), failure: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [InvoicesComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { can: () => true } },
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { t, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(InvoicesComponent);
  });
  afterEach(() => http.verify());

  function answer(url: string, data: unknown): void {
    http.expectOne((r) => r.url.endsWith(url)).flush({ data });
    fixture.detectChanges();
  }

  function list(...content: object[]): void {
    answer('/invoices/me', { content, totalElements: content.length, totalPages: 1 });
  }

  function open(options: object, ...invoices: object[]): void {
    fixture.detectChanges();
    answer('/payments/options', options);
    answer('/invoices/estimate', estimate);
    list(...invoices);
  }

  const page = (): HTMLElement => fixture.nativeElement;
  const text = () => page().textContent!.replace(/\s+/g, ' ');
  const buttons = (label: string) =>
    [...page().querySelectorAll('button')].filter((b) => b.textContent!.trim() === label);
  function click(label: string, last = false): void {
    const found = buttons(label);
    (last ? found.at(-1) : found[0])!.click();
    fixture.detectChanges();
  }

  it('shows the month an invoice bills and what it is made of', () => {
    open(live, invoice);
    expect(page().querySelector('tbody')!.textContent).toContain('2026-11');
    click('inv.details', true);
    const dialog = page().querySelector('[role=dialog]')!.textContent!.replace(/\s+/g, ' ');
    for (const part of [
      'inv.details_title INV-1',
      'Nov 16, 2026 – Nov 30, 2026',
      'inv.line_share 50$24.50',
      'inv.line_calls Tier 2 2,000 $0.005$10.00',
      'inv.line_discount TET-$3.45',
      'inv.line_vat 10$3.11',
      '$34.16',
      '869,372 VND',
    ])
      expect(dialog).toContain(part);
    // A step without calls says nothing.
    expect(dialog).not.toContain('Tier 3');
  });

  it('shows what the running month costs so far, and its calls by day', () => {
    open(live);
    expect(text()).toContain('inv.this_month 2026-12');
    expect(page().querySelector('[data-testid=this-month]')!.textContent).toContain('$64.90');
    expect(text()).toContain('inv.this_month_calls 1,234');
    click('inv.by_day');
    answer('/invoices/usage/daily', [
      { day: '2026-12-02', delivered: 1200, cached: 30, pending: 0, aborted: 4 },
    ]);
    expect(page().querySelector('[role=dialog]')!.textContent).toContain('Dec 2, 2026');
    expect(page().querySelector('[role=dialog]')!.textContent).toContain('1,200');
  });

  it('shows where to transfer the money once payments are on', () => {
    open(live, invoice);
    // Invoices come by themselves here, so nobody issues them by hand.
    expect(buttons('inv.auto_btn')).toEqual([]);
    click('inv.pay');
    answer('/payments/vietqr/i-1', {
      sandbox: false,
      bankName: 'Test Bank',
      accountNumber: '0011',
      accountHolderName: 'Saas',
      amountVnd: 869372,
      amountUsd: 34.16,
      transferMemo: 'INV-1',
    });
    for (const part of ['inv.pay_title', 'Test Bank', '0011', '869,372 VND'])
      expect(text()).toContain(part);
    expect(buttons('inv.bank_confirmed_btn')).toEqual([]);
    // The bank may have confirmed while the dialog was open.
    click('btn.close');
    list({ ...invoice, status: 'PAID' });
    expect(buttons('inv.pay')).toEqual([]);
  });

  it('pays only in simulation where the sandbox is on', () => {
    open({ enabled: true, sandbox: true, canIssue: true, automatic: false }, invoice);
    expect(buttons('inv.auto_btn')).toHaveLength(1);
    click('inv.pay_vietqr');
    answer('/payments/vietqr/i-1', { sandbox: true, amountVnd: 1, amountUsd: 1 });
    click('inv.bank_confirmed_btn');
    answer('/payments/sandbox/vietqr/i-1/simulate', {});
    expect(toast.success).toHaveBeenCalledWith('inv.sandbox_paid');
    list({ ...invoice, status: 'PAID' });
  });

  it('offers no payment while payments are off, and says why an invoice was cancelled', () => {
    const cancelled = { ...invoice, id: 'i-2', status: 'CANCELLED', cancelReason: 'Wrong plan' };
    open({ enabled: false, sandbox: false, canIssue: false, automatic: false }, invoice, cancelled);
    for (const label of ['inv.pay', 'inv.pay_vietqr', 'inv.auto_btn'])
      expect(buttons(label)).toEqual([]);
    expect(text()).toContain('invoice_status.CANCELLED');
    click('inv.details', true);
    expect(text()).toContain('inv.cancelled_because Wrong plan');
  });
});
