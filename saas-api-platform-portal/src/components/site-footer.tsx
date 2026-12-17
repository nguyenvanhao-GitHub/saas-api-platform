import Link from 'next/link';
import type { Dictionary } from '@/i18n/get-dictionary';
import { type Locale, localePath } from '@/i18n/locales';
import { config } from '@/lib/config';

export function SiteFooter({ lang, t }: { lang: Locale; t: Dictionary }) {
  return (
    <footer className="border-t border-slate-800 py-10 text-sm text-slate-500">
      <div className="container-page flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p>{t.footer.tagline}</p>
        <nav aria-label={t.footer.label} className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href={localePath(lang, '/docs')} className="hover:text-slate-300">
            {t.nav.docs}
          </Link>
          <Link href={localePath(lang, '/status')} className="hover:text-slate-300">
            {t.nav.status}
          </Link>
          <a href={`${config.gatewayOrigin}/docs`} className="hover:text-slate-300">
            OpenAPI
          </a>
          <a
            href="https://github.com/nguyenvanhao-GitHub/saas-api-platform"
            className="hover:text-slate-300"
          >
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
