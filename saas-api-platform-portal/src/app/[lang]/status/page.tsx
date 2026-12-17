import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { StatusBoard } from '@/components/status-board';
import { type Dictionary, getDictionary } from '@/i18n/get-dictionary';
import { format } from '@/i18n/format-message';
import { hasLocale, type Locale } from '@/i18n/locales';
import { alternates } from '@/i18n/metadata';
import { getPublicStatus, STATUS_REVALIDATE_SECONDS } from '@/lib/api/public';

export async function generateMetadata({ params }: PageProps<'/[lang]/status'>): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = await getDictionary(lang);
  return {
    title: t.status.title,
    description: t.status.metaDescription,
    alternates: alternates(lang, '/status'),
  };
}

export default async function StatusPage({ params }: PageProps<'/[lang]/status'>) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <div className="container-page max-w-4xl py-14">
      <h1 className="text-3xl font-bold tracking-tight text-white">{t.status.title}</h1>
      <p className="mt-3 text-slate-400">
        {format(t.status.lead, { seconds: STATUS_REVALIDATE_SECONDS })}
      </p>
      <div className="mt-8">
        <Suspense fallback={<div aria-busy className="card h-80 animate-pulse" />}>
          <LiveStatus lang={lang} t={t} />
        </Suspense>
      </div>
    </div>
  );
}

async function LiveStatus({ lang, t }: { lang: Locale; t: Dictionary }) {
  const result = await getPublicStatus();
  if (!result.ok) {
    return (
      <p role="alert" className="card p-6 text-sm text-amber-200">
        {result.error === 'unreachable' ? t.errors.unreachable : t.errors.statusFailed}
      </p>
    );
  }
  return <StatusBoard status={result.data} lang={lang} t={{ ...t.status, duration: t.duration }} />;
}
