import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DOCS, findDoc } from '@/content/docs';
import { DOC_BODIES } from '@/content/docs/pages';

/** Every doc page is prerendered at build time. */
export function generateStaticParams() {
  return DOCS.map((doc) => ({ slug: doc.slug }));
}

export async function generateMetadata({ params }: PageProps<'/docs/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const doc = findDoc(slug);
  if (!doc) return { title: 'Không tìm thấy trang' };
  return {
    title: doc.title,
    description: doc.description,
    alternates: { canonical: `/docs/${doc.slug}` },
    openGraph: { title: doc.title, description: doc.description, type: 'article' },
  };
}

export default async function DocPage({ params }: PageProps<'/docs/[slug]'>) {
  const { slug } = await params;
  const doc = findDoc(slug);
  if (!doc) notFound();

  const Body = DOC_BODIES[doc.slug];
  const index = DOCS.findIndex((item) => item.slug === doc.slug);
  const previous = DOCS[index - 1];
  const next = DOCS[index + 1];

  return (
    <article className="doc">
      <h1>{doc.title}</h1>
      <p className="text-lg text-slate-400">{doc.description}</p>
      <Body />
      <nav
        aria-label="Trang trước và sau"
        className="mt-14 flex justify-between gap-4 border-t border-slate-800 pt-6 text-sm"
      >
        {previous ? <Link href={`/docs/${previous.slug}`}>← {previous.title}</Link> : <span />}
        {next ? <Link href={`/docs/${next.slug}`}>{next.title} →</Link> : <span />}
      </nav>
    </article>
  );
}
