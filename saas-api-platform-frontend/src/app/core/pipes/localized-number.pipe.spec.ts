import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslationService } from '../services/translation.service';
import { LocalizedNumberPipe, MoneyPipe } from './localized-number.pipe';

describe('numbers and money', () => {
  const currentLang = signal('en');
  const run = <T>(work: () => T) => TestBed.runInInjectionContext(work);

  beforeEach(() => {
    currentLang.set('en');
    TestBed.configureTestingModule({
      providers: [{ provide: TranslationService, useValue: { currentLang } }],
    });
  });

  it('follow the language of the console', () => {
    const number = run(() => new LocalizedNumberPipe());
    const money = run(() => new MoneyPipe());
    expect(number.transform(1234567.891)).toBe('1,234,567.89');
    expect(money.transform(1234.5)).toBe('$1,234.50');
    expect(money.transform(0.005, 'USD', 4)).toBe('$0.005');
    currentLang.set('vi');
    // A Vietnamese reader takes "1,000" for one.
    expect(number.transform(1000)).toBe('1.000');
    expect(money.transform(-49)).toBe('-$49,00');
    expect(money.transform(2463560, 'VND')).toBe('2.463.560 VND');
  });

  it('leave out what is not known', () => {
    expect(run(() => new LocalizedNumberPipe()).transform(undefined)).toBeNull();
    expect(run(() => new MoneyPipe()).transform(null)).toBeNull();
    expect(run(() => new MoneyPipe()).transform(0)).toBe('$0.00');
  });
});
