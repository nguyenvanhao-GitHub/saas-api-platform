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
  const template = CATALOGS[locale ?? RequestContext.getLocale()][key] ?? vi[key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
