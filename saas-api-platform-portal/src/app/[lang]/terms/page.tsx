import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LegalPage } from '@/components/legal-page';
import { legalMetadata } from '@/content/legal';
import { getDictionary } from '@/i18n/get-dictionary';
import { hasLocale } from '@/i18n/locales';

export async function generateMetadata({ params }: PageProps<'/[lang]/terms'>): Promise<Metadata> {
  return legalMetadata((await params).lang, 'terms');
}

export default async function TermsPage({ params }: PageProps<'/[lang]/terms'>) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return <LegalPage lang={lang} slug="terms" t={(await getDictionary(lang)).legal} />;
}
