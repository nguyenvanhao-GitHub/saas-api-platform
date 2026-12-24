import { IconName } from '../../core/components/icon.component';

/**
 * Sidebar menu of the console, from daily work to settings and help. The
 * platform administration, which only its admins see, is near the top because
 * it is their main work. Each entry is shown when the member holds
 * `permission` in the active organization (or is a platform admin for the
 * admin section). The account page is in the user menu of the header.
 */
export interface NavItem {
  /** Translation key of the label. */
  label: string;
  /** None for the status page, which shows the state of the gateway as a dot. */
  icon?: IconName;
  route?: string;
  /** A page outside the console, opened in a new tab. */
  external?: 'portal-docs' | 'api-reference';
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
      { label: 'nav.dashboard', icon: 'home', route: '/dashboard' },
      { label: 'nav.playground', icon: 'code', route: '/playground' },
    ],
  },
  {
    title: 'nav.section_admin',
    adminOnly: true,
    items: [
      { label: 'nav.admin_dashboard', icon: 'chart', route: '/admin/dashboard' },
      { label: 'nav.admin_organizations', icon: 'building', route: '/admin/organizations' },
      { label: 'nav.admin_users', icon: 'user', route: '/admin/users' },
      { label: 'nav.admin_products', icon: 'cube', route: '/admin/products' },
      { label: 'nav.admin_coupons', icon: 'tag', route: '/admin/coupons' },
      { label: 'nav.admin_billing', icon: 'card', route: '/admin/billing' },
      { label: 'nav.admin_firewall', icon: 'shield', route: '/admin/firewall' },
      { label: 'nav.admin_audit', icon: 'clipboard', route: '/admin/audit-logs' },
    ],
  },
  {
    title: 'nav.section_gateway',
    items: [
      { label: 'nav.apis', icon: 'server', route: '/apis', permission: 'upstream:read' },
      { label: 'nav.api_keys', icon: 'key', route: '/api-keys', permission: 'apikey:read' },
      {
        label: 'nav.endpoint_policies',
        icon: 'sliders',
        route: '/endpoint-policies',
        permission: 'upstream:read',
      },
      { label: 'nav.firewall', icon: 'lock', route: '/firewall', permission: 'firewall:read' },
      { label: 'nav.webhooks', icon: 'link', route: '/webhooks' },
    ],
  },
  {
    title: 'nav.section_observability',
    items: [
      { label: 'nav.tracing', icon: 'trend', route: '/tracing', permission: 'usage:read' },
      { label: 'nav.live_logs', icon: 'terminal', route: '/live-logs', permission: 'usage:read' },
      { label: 'nav.alerts', icon: 'bell', route: '/alerts' },
      { label: 'nav.status', route: '/status', statusDot: true },
    ],
  },
  {
    title: 'nav.section_billing',
    items: [
      { label: 'nav.marketplace', icon: 'bag', route: '/marketplace' },
      { label: 'nav.invoices', icon: 'document', route: '/invoices' },
      { label: 'nav.billing_calculator', icon: 'calculator', route: '/billing-calculator' },
    ],
  },
  {
    title: 'nav.section_organization',
    items: [
      { label: 'nav.teams', icon: 'users', route: '/teams', permission: 'member:read' },
      { label: 'nav.activity', icon: 'clock', route: '/activity', permission: 'audit:read' },
    ],
  },
  {
    title: 'nav.section_help',
    items: [
      { label: 'nav.support', icon: 'lifebuoy', route: '/support-tickets' },
      { label: 'nav.docs_explorer', icon: 'book', external: 'portal-docs' },
      { label: 'btn.docs', icon: 'external', external: 'api-reference' },
    ],
  },
];
