import { type NextRequest, NextResponse } from 'next/server';
import { hasLocale, LOCALE_COOKIE, negotiateLocale } from '@/i18n/locales';

/**
 * Every page lives under /{lang}. A path without a language is redirected to
 * the visitor's language: the one they picked before (cookie), otherwise the
 * best match for Accept-Language, otherwise Vietnamese.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split('/')[1];
  if (hasLocale(first)) return;

  const stored = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = hasLocale(stored)
    ? stored
    : negotiateLocale(request.headers.get('accept-language'));
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === '/' ? '' : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  // All but Next's own files and those at the root. A page that does not exist, such as
  // /pricing.html, also goes to a language first: the 404 page there is translated.
  matcher: ['/((?!_next/|(?:favicon\\.ico|icon\\.svg|robots\\.txt|sitemap\\.xml)$).*)'],
};
