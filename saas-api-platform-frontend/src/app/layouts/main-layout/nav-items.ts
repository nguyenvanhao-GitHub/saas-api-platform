import { IconName } from '../../core/components/icon.component';

/**
 * Sidebar menu of the console: the overview, then the work on the gateway, what
 * happens there, and the organization. Platform administration, which only its
 * admins see, is near the top because it is their main work; they can fold it.
 * Each entry is shown when the member holds `permission` in the active
 * organization. The account, the status page and the documentation are in the
 * user menu of the header, the billing estimator on the page of the plans.
 */
export interface NavItem {
  /** Translation key of the label. */
  label: string;
  icon: IconName;
  route: string;
  permission?: string;
}

export interface NavSection {
  /** Translation key of the heading. None for the overview, which stands alone. */
  title?: string;
  adminOnly?: boolean;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  { items: [{ label: 'nav.dashboard', icon: 'home', route: '/dashboard' }] },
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
      { label: 'nav.playground', icon: 'code', route: '/playground' },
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
    ],
  },
  {
    title: 'nav.section_organization',
    items: [
      { label: 'nav.teams', icon: 'users', route: '/teams', permission: 'member:read' },
      { label: 'nav.marketplace', icon: 'bag', route: '/marketplace' },
      { label: 'nav.invoices', icon: 'document', route: '/invoices' },
      { label: 'nav.activity', icon: 'clock', route: '/activity', permission: 'audit:read' },
    ],
  },
];

/** Always in view below the menu. */
export const NAV_FOOTER: NavItem = {
  label: 'nav.support',
  icon: 'lifebuoy',
  route: '/support-tickets',
};
