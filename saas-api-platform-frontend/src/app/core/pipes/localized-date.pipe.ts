import { formatDate, registerLocaleData } from '@angular/common';
import localeJa from '@angular/common/locales/ja';
import localeKo from '@angular/common/locales/ko';
import localeVi from '@angular/common/locales/vi';
import localeZh from '@angular/common/locales/zh';
import { inject, Pipe, PipeTransform } from '@angular/core';
import { TranslationService } from '../services/translation.service';

registerLocaleData(localeVi);
registerLocaleData(localeJa);
registerLocaleData(localeKo);
registerLocaleData(localeZh);

/**
 * `date` that follows the language chosen in the console ("17 thg 12, 2026",
 * "2026/12/17", "2026. 12. 17."), so switching language reformats dates too.
 * Fixed patterns such as 'HH:mm' keep using Angular's `date`. Billing days and
 * months are UTC ones: pass 'UTC' for those.
 */
@Pipe({ name: 'appDate', standalone: true, pure: false })
export class LocalizedDatePipe implements PipeTransform {
  private readonly i18n = inject(TranslationService);

  transform(
    value: string | number | Date | null | undefined,
    format = 'medium',
    timezone?: string,
  ): string | null {
    if (value === null || value === undefined || value === '') return null;
    return formatDate(value, format, this.i18n.currentLang(), timezone);
  }
}
