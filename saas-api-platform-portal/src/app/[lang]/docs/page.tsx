import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { docsFor } from '@/content/docs';
import { getDictionary } from '@/i18n/get-dictionary';
import { hasLocale, localePath } from '@/i18n/locales';
import { alternates } from '@/i18n/metadata';
import { config } from '@/lib/config';

export async function generateMetadata({ params }: PageProps<'/[lang]/docs'>): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = (await getDictionary(lang)).docs;
  return {
    title: t.title,
    description: t.metaDescription,
    alternates: alternates(lang, '/docs'),
  };
}

export default async function DocsIndexPage({ params }: PageProps<'/[lang]/docs'>) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = (await getDictionary(lang)).docs;
  return (
    <article className="doc">
      <h1>{t.title}</h1>
      <p>
        {t.intro} <a href={`${config.gatewayOrigin}/docs`}>{t.introLink}</a>
      </p>
      <ul className="mt-8 grid list-none gap-3 pl-0 sm:grid-cols-2">
        {docsFor(lang).map((doc) => (
          <li key={doc.slug} className="card p-5">
            <Link
              href={localePath(lang, `/docs/${doc.slug}`)}
              className="font-semibold text-white no-underline hover:text-brand-300"
            >
              {doc.title}
            </Link>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">{doc.description}</p>
          </li>
        ))}
      </ul>
    </article>
  );
}
