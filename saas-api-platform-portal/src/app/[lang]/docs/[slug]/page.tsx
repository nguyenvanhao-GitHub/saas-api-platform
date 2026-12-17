import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DOC_SLUGS, docsFor, findDoc } from '@/content/docs';
import { DOC_BODIES } from '@/content/docs/bodies';
import { getDictionary } from '@/i18n/get-dictionary';
import { hasLocale, localePath, OG_LOCALES } from '@/i18n/locales';
import { alternates } from '@/i18n/metadata';

/** Every doc page is prerendered at build time, in every language (lang comes from the layout). */
export function generateStaticParams() {
  return DOC_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: PageProps<'/[lang]/docs/[slug]'>): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) return {};
  const doc = findDoc(lang, slug);
  if (!doc) return { title: (await getDictionary(lang)).notFound.title };
  return {
    title: doc.title,
    description: doc.description,
    alternates: alternates(lang, `/docs/${doc.slug}`),
    openGraph: {
      title: doc.title,
      description: doc.description,
      type: 'article',
      locale: OG_LOCALES[lang],
    },
  };
}

export default async function DocPage({ params }: PageProps<'/[lang]/docs/[slug]'>) {
  const { lang, slug } = await params;
  if (!hasLocale(lang)) notFound();
  const doc = findDoc(lang, slug);
  if (!doc) notFound();

  const t = (await getDictionary(lang)).docs;
  const Body = DOC_BODIES[lang][doc.slug];
  const docs = docsFor(lang);
  const index = docs.findIndex((item) => item.slug === doc.slug);
  const previous = docs[index - 1];
  const next = docs[index + 1];

  return (
    <article className="doc">
      <h1>{doc.title}</h1>
      <p className="text-lg text-slate-400">{doc.description}</p>
      <Body />
      <nav
        aria-label={t.prevNext}
        className="mt-14 flex justify-between gap-4 border-t border-slate-800 pt-6 text-sm"
      >
        {previous ? (
          <Link href={localePath(lang, `/docs/${previous.slug}`)}>← {previous.title}</Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={localePath(lang, `/docs/${next.slug}`)}>{next.title} →</Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  );
}
