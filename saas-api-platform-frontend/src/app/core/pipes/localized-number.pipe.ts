import { formatNumber } from '@angular/common';
import { inject, Pipe, PipeTransform } from '@angular/core';
import { Language, TranslationService } from '../services/translation.service';
// Registers how each language writes numbers.
import './localized-date.pipe';

type Amount = number | null | undefined;

/** `format` as for Angular's `number`: fewest integer digits, fewest and most decimals. */
export const localNumber = (value: number, lang: Language, format = '1.0-2'): string =>
  formatNumber(value, lang, format);

/**
 * "$1,234.50" and "2,463,560 VND", with the separators of the language. `decimals` are the
 * most a dollar amount shows: the price of one call ($0.005) needs more than two.
 */
export function localMoney(
  value: number,
  lang: Language,
  currency: 'USD' | 'VND' = 'USD',
  decimals = 2,
): string {
  if (currency === 'VND') return `${localNumber(value, lang, '1.0-0')} VND`;
  return `${value < 0 ? '-' : ''}$${localNumber(Math.abs(value), lang, `1.2-${decimals}`)}`;
}

/** `number` in the language chosen in the console: 1,000 in English, 1.000 in Vietnamese. */
@Pipe({ name: 'appNumber', standalone: true, pure: false })
export class LocalizedNumberPipe implements PipeTransform {
  private readonly i18n = inject(TranslationService);

  transform(value: number, format?: string): string;
  transform(value: Amount, format?: string): string | null;
  transform(value: Amount, format?: string): string | null {
    return value == null ? null : localNumber(value, this.i18n.currentLang(), format);
  }
}

/** An amount of money: `{{ 49 | appMoney }}`, `{{ 1245000 | appMoney: 'VND' }}`. */
@Pipe({ name: 'appMoney', standalone: true, pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly i18n = inject(TranslationService);

  transform(value: Amount, currency?: 'USD' | 'VND', decimals?: number): string | null {
    return value == null ? null : localMoney(value, this.i18n.currentLang(), currency, decimals);
  }
}
