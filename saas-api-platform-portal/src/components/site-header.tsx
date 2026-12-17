import Link from 'next/link';
import { config } from '@/lib/config';
import { NavLink } from './nav-link';

const NAV = [
  { href: '/pricing', label: 'Bảng giá' },
  { href: '/docs', label: 'Tài liệu' },
  { href: '/status', label: 'Trạng thái' },
] as const;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur">
      <div className="container-page flex h-16 items-center gap-6">
        <Link href="/" className="flex items-center gap-2.5 font-semibold text-white">
          <span
            aria-hidden
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-indigo-600 text-sm font-bold"
          >
            S
          </span>
          <span>SaaS API Platform</span>
        </Link>
        <nav aria-label="Chính" className="hidden items-center gap-1 sm:flex">
          {NAV.map((item) => (
            <NavLink key={item.href} href={item.href}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a href={`${config.consoleUrl}/login`} className="btn-secondary px-3 py-2">
            Đăng nhập
          </a>
          <a
            href={`${config.consoleUrl}/register`}
            className="btn-primary hidden px-3 py-2 sm:inline-flex"
          >
            Dùng thử miễn phí
          </a>
        </div>
      </div>
      <nav aria-label="Chính (di động)" className="container-page flex gap-1 pb-2 sm:hidden">
        {NAV.map((item) => (
          <NavLink key={item.href} href={item.href}>
            {item.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
