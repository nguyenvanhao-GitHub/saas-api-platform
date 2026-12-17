import { notFound } from 'next/navigation';
import { NavLink } from '@/components/nav-link';
import { docsFor } from '@/content/docs';
import { getDictionary } from '@/i18n/get-dictionary';
import { hasLocale, localePath } from '@/i18n/locales';

export default async function DocsLayout({ children, params }: LayoutProps<'/[lang]/docs'>) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = (await getDictionary(lang)).docs;
  return (
    <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-8 py-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10 lg:py-12">
      <aside>
        <p className="label mb-3">{t.label}</p>
        <nav
          aria-label={t.label}
          className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:sticky lg:top-24 lg:flex-col lg:gap-0.5 lg:overflow-visible"
        >
          <NavLink href={localePath(lang, '/docs')} exact>
            {t.overview}
          </NavLink>
          {docsFor(lang).map((doc) => (
            <NavLink key={doc.slug} href={localePath(lang, `/docs/${doc.slug}`)}>
              {doc.title}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div>{children}</div>
    </div>
  );
}
