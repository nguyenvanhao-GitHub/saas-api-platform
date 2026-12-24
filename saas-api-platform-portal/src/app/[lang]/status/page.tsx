import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { AutoRefresh } from '@/components/auto-refresh';
import { StatusBoard, StatusOutage } from '@/components/status-board';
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
        <Suspense
          fallback={
            <div aria-busy className="card h-80 animate-pulse motion-reduce:animate-none" />
          }
        >
          <LiveStatus lang={lang} t={t} />
        </Suspense>
      </div>
      <AutoRefresh seconds={STATUS_REVALIDATE_SECONDS} />
    </div>
  );
}

async function LiveStatus({ lang, t }: { lang: Locale; t: Dictionary }) {
  const result = await getPublicStatus();
  const texts = { ...t.status, duration: t.duration };
  if (!result.ok) {
    return (
      <StatusOutage
        message={result.error === 'unreachable' ? t.errors.unreachable : t.errors.statusFailed}
        checkedAt={result.checkedAt}
        lang={lang}
        t={texts}
      />
    );
  }
  return <StatusBoard status={result.data} lang={lang} t={texts} />;
}
