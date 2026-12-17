import type { Metadata } from 'next';
import { DEFAULT_LOCALE, type Locale, LOCALE_TAGS, LOCALES, localePath } from './locales';

/**
 * Canonical URL of a page in `lang`, plus hreflang links to the same page in
 * every language, so search engines show each reader their own language.
 */
export function alternates(lang: Locale, path: string): Metadata['alternates'] {
  const languages: Record<string, string> = Object.fromEntries(
    LOCALES.map((locale) => [LOCALE_TAGS[locale], localePath(locale, path)]),
  );
  languages['x-default'] = localePath(DEFAULT_LOCALE, path);
  return { canonical: localePath(lang, path), languages };
}
