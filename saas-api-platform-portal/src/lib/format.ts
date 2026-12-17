import { format } from '@/i18n/format-message';
import { type Locale, LOCALE_TAGS } from '@/i18n/locales';

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});
const usdPrecise = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 4,
});

/** Prices stay in USD notation everywhere; counts use the reader's digit grouping. */
export const formatUsd = (value: number) => usd.format(value);
/** Unit prices such as $0.005 per call need more decimals than totals. */
export const formatUnitUsd = (value: number) => usdPrecise.format(value);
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
