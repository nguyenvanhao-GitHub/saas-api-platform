import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ToastService } from './toast.service';
import { TranslationService } from './translation.service';

describe('ToastService', () => {
  let toast: ToastService;

  beforeEach(() => {
    jest.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [{ provide: TranslationService, useValue: { t: (key: string) => key } }],
    });
    toast = TestBed.inject(ToastService);
  });
  afterEach(() => jest.useRealTimers());

  const shown = () => toast.toasts().map(({ type, message }) => [type, message]);

  it('never rewrites a text, whatever numbers are in it', () => {
    toast.success('Coupon SALE403 created');
    toast.error('Invoice INV-2026-401 not found');
    expect(shown()).toEqual([
      ['success', 'Coupon SALE403 created'],
      ['error', 'Invoice INV-2026-401 not found'],
    ]);
  });

  it('gives the reason of the API, and the words of the page when there is none', () => {
    toast.failure(new HttpErrorResponse({ status: 409, error: { detail: 'Code taken' } }), 'x');
    toast.failure(new HttpErrorResponse({ status: 502, error: '<html>' }), 'Could not save');
    toast.failure(new HttpErrorResponse({ status: 0 }), 'Could not save');
    expect(shown().map(([, message]) => message)).toEqual([
      'Code taken',
      'Could not save',
      'toast.offline',
    ]);
  });

  it('keeps a long text on screen longer than a short one', () => {
    toast.success('Saved');
    toast.success('x'.repeat(100));
    jest.advanceTimersByTime(4000);
    expect(shown()).toHaveLength(1);
    jest.advanceTimersByTime(3000);
    expect(shown()).toHaveLength(0);
  });
});
