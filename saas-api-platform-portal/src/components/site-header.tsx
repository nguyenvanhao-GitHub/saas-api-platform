import Link from 'next/link';
import type { Dictionary } from '@/i18n/get-dictionary';
import { type Locale, localePath } from '@/i18n/locales';
import { consoleLink } from '@/lib/config';
import { LanguageMenu } from './language-menu';
import { NavLink } from './nav-link';

export function SiteHeader({ lang, t }: { lang: Locale; t: Dictionary['nav'] }) {
  const nav = [
    { href: localePath(lang, '/pricing'), label: t.pricing },
    { href: localePath(lang, '/docs'), label: t.docs },
    { href: localePath(lang, '/status'), label: t.status },
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur">
      <div className="container-page flex h-16 items-center gap-6">
        <Link
          href={localePath(lang)}
          className="flex items-center gap-2.5 font-semibold text-white"
        >
          <span
            aria-hidden
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-indigo-600 text-sm font-bold"
          >
            S
          </span>
          <span className="hidden sm:inline">SaaS API Platform</span>
        </Link>
        <nav aria-label={t.main} className="hidden items-center gap-1 sm:flex">
          {nav.map((item) => (
            <NavLink key={item.href} href={item.href}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <LanguageMenu lang={lang} label={t.language} />
          <a href={consoleLink('login', lang)} className="btn-secondary px-3 py-2">
            {t.signIn}
          </a>
          <a
            href={consoleLink('register', lang)}
            className="btn-primary hidden px-3 py-2 md:inline-flex"
          >
            {t.tryFree}
          </a>
        </div>
      </div>
      <nav aria-label={t.mainMobile} className="container-page flex gap-1 pb-2 sm:hidden">
        {nav.map((item) => (
          <NavLink key={item.href} href={item.href}>
            {item.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
