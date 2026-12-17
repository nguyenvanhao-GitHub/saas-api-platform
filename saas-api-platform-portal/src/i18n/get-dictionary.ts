import 'server-only';
import type { Locale } from './locales';
import type vi from './dictionaries/vi.json';

export type Dictionary = typeof vi;

const loaders: Record<Locale, () => Promise<Dictionary>> = {
  vi: () => import('./dictionaries/vi.json').then((m) => m.default),
  en: () => import('./dictionaries/en.json').then((m) => m.default),
  ja: () => import('./dictionaries/ja.json').then((m) => m.default),
  ko: () => import('./dictionaries/ko.json').then((m) => m.default),
  zh: () => import('./dictionaries/zh.json').then((m) => m.default),
};

/** Texts of the public site in one language; only loaded on the server. */
export function getDictionary(locale: Locale): Promise<Dictionary> {
  return loaders[locale]();
}
