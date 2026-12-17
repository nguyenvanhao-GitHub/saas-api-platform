import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getDictionary } from '@/i18n/get-dictionary';
import { hasLocale, LOCALE_TAGS, LOCALES, OG_LOCALES } from '@/i18n/locales';
import { alternates } from '@/i18n/metadata';
import { config } from '@/lib/config';
import '../globals.css';

/** Every page is prerendered once per language. */
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = await getDictionary(lang);
  return {
    metadataBase: new URL(config.siteUrl),
    title: { default: t.meta.title, template: '%s · SaaS API Platform' },
    description: t.meta.description,
    alternates: alternates(lang, '/'),
    openGraph: { type: 'website', siteName: 'SaaS API Platform', locale: OG_LOCALES[lang] },
  };
}

export const viewport: Viewport = {
  themeColor: '#020617',
};

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <html lang={LOCALE_TAGS[lang]} className="h-full">
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-brand-600 focus:px-3 focus:py-2 focus:text-white"
        >
          {t.nav.skip}
        </a>
        <SiteHeader lang={lang} t={t.nav} />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter lang={lang} t={t} />
      </body>
    </html>
  );
}
