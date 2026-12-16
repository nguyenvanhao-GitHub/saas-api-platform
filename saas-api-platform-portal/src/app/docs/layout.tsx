import { NavLink } from '@/components/nav-link';
import { DOCS } from '@/content/docs';

export default function DocsLayout({ children }: LayoutProps<'/docs'>) {
  return (
    <div className="container-page grid grid-cols-[minmax(0,1fr)] gap-8 py-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-10 lg:py-12">
      <aside>
        <p className="label mb-3">Tài liệu</p>
        <nav
          aria-label="Tài liệu"
          className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:sticky lg:top-24 lg:flex-col lg:gap-0.5 lg:overflow-visible"
        >
          <NavLink href="/docs" exact>
            Tổng quan
          </NavLink>
          {DOCS.map((doc) => (
            <NavLink key={doc.slug} href={`/docs/${doc.slug}`}>
              {doc.title}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div>{children}</div>
    </div>
  );
}
