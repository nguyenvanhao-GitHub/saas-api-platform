'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

/** The only client code in the header: it needs the current path to mark the active item. */
export function NavLink({
  href,
  children,
  exact = false,
}: {
  href: string;
  children: ReactNode;
  /** Only the exact path is active, not its children (for index pages such as /docs). */
  exact?: boolean;
}) {
  const pathname = usePathname();
  const active = pathname === href || (!exact && pathname.startsWith(`${href}/`));
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`shrink-0 rounded-lg px-3 py-1.5 text-sm transition-colors ${
        active ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
      }`}
    >
      {children}
    </Link>
  );
}
