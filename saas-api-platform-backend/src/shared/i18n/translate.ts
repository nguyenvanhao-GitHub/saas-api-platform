import { RequestContext } from '../http/request-context';
import { Locale } from './locales';
import { en } from './messages/en';
import { ja } from './messages/ja';
import { ko } from './messages/ko';
import { MessageKey, Messages, vi } from './messages/vi';
import { zh } from './messages/zh';

export type { MessageKey } from './messages/vi';
export type MessageParams = Record<string, string | number>;

export const CATALOGS: Record<Locale, Messages> = { vi, en, ja, ko, zh };

/**
 * The message for `key` in `locale`, or in the language of the current
 * request (Accept-Language), with `{name}` placeholders filled from `params`.
 * Outside a request (cron jobs) it falls back to Vietnamese.
 */
export function t(key: MessageKey, params?: MessageParams, locale?: Locale): string {
  const language = locale ?? RequestContext.getLocale();
  const template = CATALOGS[language][key] ?? vi[key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? shown(name, params[name], language) : match,
  );
}

/** Numbers as the reader writes them: 1.525.728 in Vietnamese, 1,525,728 in English. */
function shown(name: string, value: string | number, locale: Locale): string {
  if (typeof value === 'number') return value.toLocaleString(locale);
  // An amount in dollars is stored as text, with its cents: "1250.50".
  if (name === 'amount' && /^\d+\.\d{2}$/.test(value)) {
    return Number(value).toLocaleString(locale, { minimumFractionDigits: 2 });
  }
  return value;
}
