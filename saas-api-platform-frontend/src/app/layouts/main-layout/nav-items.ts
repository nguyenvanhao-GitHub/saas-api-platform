/**
 * Sidebar menu of the console. Each entry is shown when the member holds
 * `permission` in the active organization (or is a platform admin for the
 * admin section). Icons are Heroicons outline paths.
 */

export const NAV_ICONS = {
  home: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
  bag: 'M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z',
  code: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4',
  key: 'M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z',
  bolt: 'M13 10V3L4 14h7v7l9-11h-7z',
  server: 'M4 7v10c0 2 1 3 3 3h10c2 0 3-1 3-3V7c0-2-1-3-3-3H7C5 4 4 5 4 7zm4 5h8m-8 4h5',
  badge:
    'M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z',
  lock: 'M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z',
  document:
    'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  bell: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9',
  users:
    'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z',
  calculator:
    'M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z',
  lifebuoy:
    'M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  book: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253',
  chart:
    'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
  user: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z',
  cube: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  tag: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
  shield:
    'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
} as const;

export type NavIcon = keyof typeof NAV_ICONS;

export interface NavItem {
  /** Translation key of the label. */
  label: string;
  icon?: NavIcon;
  /** Tailwind class for the icon colour on hover. */
  hover?: string;
  route?: string;
  /** Opens the developer portal docs in a new tab instead of a route. */
  external?: 'portal-docs';
  permission?: string;
  /** Rendered as a live status dot (public status page, new tab). */
  statusDot?: boolean;
}

export interface NavSection {
  title: string;
  adminOnly?: boolean;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: 'nav.section_core',
    items: [
      {
        label: 'nav.dashboard',
        icon: 'home',
        hover: 'group-hover:text-brand-400',
        route: '/dashboard',
      },
      {
        label: 'nav.marketplace',
        icon: 'bag',
        hover: 'group-hover:text-brand-400',
        route: '/marketplace',
      },
      {
        label: 'nav.playground',
        icon: 'code',
        hover: 'group-hover:text-cyan-400',
        route: '/playground',
      },
      {
        label: 'nav.profile',
        icon: 'user',
        hover: 'group-hover:text-brand-400',
        route: '/profile',
      },
      {
        label: 'nav.webhooks',
        icon: 'bolt',
        hover: 'group-hover:text-amber-400',
        route: '/webhooks',
      },
    ],
  },
  {
    title: 'nav.section_gateway',
    items: [
      {
        label: 'nav.apis',
        icon: 'server',
        hover: 'group-hover:text-brand-400',
        route: '/apis',
        permission: 'upstream:read',
      },
      {
        label: 'nav.api_keys',
        icon: 'key',
        hover: 'group-hover:text-brand-400',
        route: '/api-keys',
        permission: 'apikey:read',
      },
      {
        label: 'nav.endpoint_policies',
        icon: 'badge',
        hover: 'group-hover:text-brand-400',
        route: '/endpoint-policies',
        permission: 'upstream:read',
      },
      {
        label: 'nav.firewall',
        icon: 'lock',
        hover: 'group-hover:text-brand-400',
        route: '/firewall',
        permission: 'firewall:read',
      },
    ],
  },
  {
    title: 'nav.section_billing',
    items: [
      {
        label: 'nav.invoices',
        icon: 'document',
        hover: 'group-hover:text-emerald-400',
        route: '/invoices',
      },
      { label: 'nav.alerts', icon: 'bell', hover: 'group-hover:text-amber-400', route: '/alerts' },
      {
        label: 'nav.teams',
        icon: 'users',
        hover: 'group-hover:text-indigo-400',
        route: '/teams',
        permission: 'member:read',
      },
      {
        label: 'nav.activity',
        icon: 'shield',
        hover: 'group-hover:text-indigo-400',
        route: '/activity',
        permission: 'audit:read',
      },
      {
        label: 'nav.billing_calculator',
        icon: 'calculator',
        hover: 'group-hover:text-emerald-400',
        route: '/billing-calculator',
      },
      {
        label: 'nav.support',
        icon: 'lifebuoy',
        hover: 'group-hover:text-cyan-400',
        route: '/support-tickets',
      },
    ],
  },
  {
    title: 'nav.section_tools',
    items: [
      {
        label: 'nav.docs_explorer',
        icon: 'book',
        hover: 'group-hover:text-brand-400',
        external: 'portal-docs',
      },
    ],
  },
  {
    title: 'nav.section_observability',
    items: [
      {
        label: 'nav.tracing',
        icon: 'chart',
        hover: 'group-hover:text-cyan-400',
        route: '/tracing',
        permission: 'usage:read',
      },
      {
        label: 'nav.live_logs',
        icon: 'chart',
        hover: 'group-hover:text-cyan-400',
        route: '/live-logs',
        permission: 'usage:read',
      },
      { label: 'nav.status', route: '/status', statusDot: true },
    ],
  },
  {
    title: 'nav.section_admin',
    adminOnly: true,
    items: [
      {
        label: 'nav.admin_dashboard',
        icon: 'chart',
        hover: 'group-hover:text-rose-400',
        route: '/admin/dashboard',
      },
      {
        label: 'nav.admin_users',
        icon: 'user',
        hover: 'group-hover:text-rose-400',
        route: '/admin/users',
      },
      {
        label: 'nav.admin_organizations',
        icon: 'users',
        hover: 'group-hover:text-rose-400',
        route: '/admin/organizations',
      },
      {
        label: 'nav.admin_billing',
        icon: 'document',
        hover: 'group-hover:text-rose-400',
        route: '/admin/billing',
      },
      {
        label: 'nav.admin_products',
        icon: 'cube',
        hover: 'group-hover:text-rose-400',
        route: '/admin/products',
      },
      {
        label: 'nav.admin_coupons',
        icon: 'tag',
        hover: 'group-hover:text-rose-400',
        route: '/admin/coupons',
      },
      {
        label: 'nav.admin_firewall',
        icon: 'shield',
        hover: 'group-hover:text-rose-400',
        route: '/admin/firewall',
      },
      {
        label: 'nav.admin_audit',
        icon: 'shield',
        hover: 'group-hover:text-rose-400',
        route: '/admin/audit-logs',
      },
    ],
  },
];
