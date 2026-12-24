'use client';

import { usePathname, useRouter } from 'next/navigation';
import { type Locale, LOCALE_COOKIE, LOCALE_NAMES, LOCALES } from '@/i18n/locales';

/** Switches to the same page in another language and remembers the choice for the proxy. */
export function LanguageMenu({ lang, label }: { lang: Locale; label: string }) {
  const pathname = usePathname();
  const router = useRouter();

  function choose(next: Locale) {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    const rest = pathname.replace(/^\/[^/]+/, '');
    router.push(`/${next}${rest}${window.location.search}${window.location.hash}`);
  }

  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        data-testid="language-menu"
        value={lang}
        onChange={(event) => choose(event.target.value as Locale)}
        className="input w-auto cursor-pointer py-2 pr-8 text-sm"
      >
        {LOCALES.map((locale) => (
          <option key={locale} value={locale}>
            {LOCALE_NAMES[locale]}
          </option>
        ))}
      </select>
    </label>
  );
}
