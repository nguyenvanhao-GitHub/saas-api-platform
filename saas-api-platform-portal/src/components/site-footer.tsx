import Link from 'next/link';
import type { Dictionary } from '@/i18n/get-dictionary';
import { type Locale, localePath } from '@/i18n/locales';
import { config } from '@/lib/config';

export function SiteFooter({ lang, t }: { lang: Locale; t: Dictionary }) {
  return (
    <footer className="border-t border-slate-800 py-10 text-sm text-slate-400">
      <div className="container-page flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p>{t.footer.tagline}</p>
        <nav aria-label={t.footer.label} className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href={localePath(lang, '/docs')} className="hover:text-slate-200">
            {t.nav.docs}
          </Link>
          <Link href={localePath(lang, '/status')} className="hover:text-slate-200">
            {t.nav.status}
          </Link>
          <Link href={localePath(lang, '/terms')} className="hover:text-slate-200">
            {t.footer.terms}
          </Link>
          <Link href={localePath(lang, '/privacy')} className="hover:text-slate-200">
            {t.footer.privacy}
          </Link>
          <a href={`${config.gatewayOrigin}/docs`} className="hover:text-slate-200">
            OpenAPI
          </a>
          <a
            href="https://github.com/nguyenvanhao-GitHub/saas-api-platform"
            className="hover:text-slate-200"
          >
            GitHub
          </a>
          {config.supportEmail ? (
            <a href={`mailto:${config.supportEmail}`} className="hover:text-slate-200">
              {t.footer.support}: {config.supportEmail}
            </a>
          ) : null}
        </nav>
      </div>
    </footer>
  );
}
