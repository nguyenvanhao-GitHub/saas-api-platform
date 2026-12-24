import type { Metadata } from 'next';
import { HREFLANG, type Locale, LOCALES, localePath } from './locales';

/**
 * hreflang links to one page: its address in every language, and as x-default
 * the address without a language, which sends each visitor to their own.
 */
export function languageLinks(path: string): Record<string, string> {
  return {
    ...Object.fromEntries(LOCALES.map((locale) => [HREFLANG[locale], localePath(locale, path)])),
    'x-default': path,
  };
}

/**
 * Canonical URL of a page in `lang`, plus hreflang links to the same page in
 * every language, so search engines show each reader their own language.
 */
export function alternates(lang: Locale, path: string): Metadata['alternates'] {
  return { canonical: localePath(lang, path), languages: languageLinks(path) };
}
