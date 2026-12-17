import Link from 'next/link';
import { getDictionary } from '@/i18n/get-dictionary';
import { DEFAULT_LOCALE, hasLocale, localePath } from '@/i18n/locales';
import { lang as rootLang } from 'next/root-params';

export default async function NotFound() {
  const value = await rootLang();
  const lang = hasLocale(value) ? value : DEFAULT_LOCALE;
  const t = (await getDictionary(lang)).notFound;
  return (
    <div className="container-page py-24 text-center">
      <p className="font-mono text-sm text-brand-400">404</p>
      <h1 className="mt-3 text-3xl font-bold text-white">{t.title}</h1>
      <p className="mt-3 text-slate-400">{t.body}</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link href={localePath(lang)} className="btn-primary">
          {t.home}
        </Link>
        <Link href={localePath(lang, '/docs')} className="btn-secondary">
          {t.docs}
        </Link>
      </div>
    </div>
  );
}
