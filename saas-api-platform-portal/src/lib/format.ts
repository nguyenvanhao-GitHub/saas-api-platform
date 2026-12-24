import { format } from '@/i18n/format-message';
import { type Locale, LOCALE_TAGS } from '@/i18n/locales';

function dollars(value: number, locale: Locale, maximumFractionDigits: number): string {
  const digits = { minimumFractionDigits: 2, maximumFractionDigits };
  return '$' + new Intl.NumberFormat(LOCALE_TAGS[locale], digits).format(value);
}

/** $1,234.50 in en, $1.234,50 in vi: the sign stays in front, the digits as the reader writes them. */
export const formatUsd = (value: number, locale: Locale = 'vi') => dollars(value, locale, 2);
/** Unit prices such as $0.005 per call need more decimals than totals. */
export const formatUnitUsd = (value: number, locale: Locale = 'vi') => dollars(value, locale, 4);
/** The đồng equivalent, grouped the way the reader writes numbers: 1.525.728 ₫ in vi, ₫1,525,728 in en. */
export const formatVnd = (value: number, locale: Locale = 'vi') =>
  new Intl.NumberFormat(LOCALE_TAGS[locale], { style: 'currency', currency: 'VND' }).format(value);
export const formatCount = (value: number, locale: Locale = 'vi') =>
  new Intl.NumberFormat(LOCALE_TAGS[locale]).format(value);

export interface DurationLabels {
  daysHours: string;
  hoursMinutes: string;
  minutes: string;
}

export function formatDuration(totalSeconds: number, labels: DurationLabels): string {
  const d = Math.floor(totalSeconds / 86_400);
  const h = Math.floor((totalSeconds % 86_400) / 3_600);
  const m = Math.floor((totalSeconds % 3_600) / 60);
  if (d > 0) return format(labels.daysHours, { d, h });
  if (h > 0) return format(labels.hoursMinutes, { h, m });
  return format(labels.minutes, { m });
}
