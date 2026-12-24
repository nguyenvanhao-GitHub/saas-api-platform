import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AdminProductsComponent } from './products.component';

const growth = {
  id: 'p-1',
  code: 'GROWTH',
  name: 'Growth',
  description: null,
  basePrice: 49,
  planType: 'TIERED',
  rateLimitPerMinute: 600,
  createdAt: '2026-12-01T00:00:00Z',
  usageTiers: [],
};
const t = (key: string, params: object = {}) => [key, ...Object.values(params)].join(' ');

describe('AdminProductsComponent', () => {
  let fixture: ComponentFixture<AdminProductsComponent>;
  let http: HttpTestingController;
  const toast = { success: jest.fn(), failure: jest.fn() };
  const ask = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    ask.mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [AdminProductsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ConfirmService, useValue: { ask } },
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { t, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminProductsComponent);
    fixture.detectChanges();
    list(growth);
  });
  afterEach(() => http.verify());

  function list(...products: object[]): void {
    http.expectOne((r) => r.method === 'GET').flush({ data: products });
    fixture.detectChanges();
  }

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
  }

  it('changes a plan in place, so a typing mistake needs no second plan', async () => {
    await click('common.edit');
    expect(fixture.nativeElement.textContent).toContain('products.edit_hint');
    type('basePrice', '59.5');
    await click('products.save_btn');
    const request = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/products/p-1'));
    expect(request.request.body).toEqual({
      code: 'GROWTH',
      name: 'Growth',
      description: '',
      basePrice: 59.5,
      planType: 'TIERED',
      rateLimitPerMinute: 600,
    });
    request.flush({ data: growth });
    fixture.detectChanges();
    expect(toast.success).toHaveBeenCalledWith('products.updated');
    expect(fixture.nativeElement.querySelector('[role=dialog]')).toBeNull();
    list(growth);
  });

  it('sends nothing until the plan is complete', async () => {
    await click('products.create_btn');
    type('code', 'fx');
    type('name', 'FX');
    await click('products.save_btn');
    http.expectNone((r) => r.method === 'POST');

    type('code', 'fx_pro');
    await click('products.save_btn');
    const request = http.expectOne((r) => r.method === 'POST');
    expect(request.request.body).toMatchObject({ code: 'FX_PRO', name: 'FX' });
    request.flush({ detail: 'Code in use' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(toast.failure).toHaveBeenCalled();
    // What was typed is still there to be corrected.
    expect(fixture.nativeElement.querySelector('[role=dialog]')).not.toBeNull();
  });

  it('says what happens to the customers of a plan that is taken off sale', async () => {
    await click('products.withdraw');
    expect(ask.mock.calls[0][0]).toBe('products.confirm_withdraw Growth');
    http.expectOne((r) => r.method === 'DELETE').flush(null);
    list();
  });
});
