import { Routes } from '@angular/router';
import { authGuard, adminGuard, guestGuard, permissionGuard } from './core/guards/auth.guard';
import { AuthLayoutComponent } from './layouts/auth-layout/auth-layout.component';
import { MainLayoutComponent } from './layouts/main-layout/main-layout.component';

/** `title` is the key of a text; PageTitleStrategy shows it in the browser tab. */
export const routes: Routes = [
  // Public Status Page (Unauthenticated)
  {
    path: 'status',
    title: 'nav.status',
    loadComponent: () =>
      import('./features/public/status/status.component').then((m) => m.PublicStatusComponent),
  },

  // Auth Layout Routes
  {
    path: '',
    component: AuthLayoutComponent,
    children: [
      { path: '', redirectTo: 'login', pathMatch: 'full' },
      {
        path: 'login',
        title: 'auth.login_title',
        canActivate: [guestGuard],
        loadComponent: () =>
          import('./features/auth/login/login.component').then((m) => m.LoginComponent),
      },
      {
        path: 'forgot-password',
        title: 'access.reset',
        loadComponent: () =>
          import('./features/auth/recovery.component').then((m) => m.RecoveryComponent),
      },
      {
        path: 'register',
        title: 'auth.register_title',
        canActivate: [guestGuard],
        loadComponent: () =>
          import('./features/auth/register/register.component').then((m) => m.RegisterComponent),
      },
    ],
  },

  // Main Dashboard Layout Routes (Protected by AuthGuard)
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      // Shows nothing. A page is rebuilt by passing through it, see core/utils/reenter.ts.
      { path: 'switching-organization', children: [] },
      // Developer Portal Routes
      {
        path: 'dashboard',
        title: 'nav.dashboard',
        loadComponent: () =>
          import('./features/observability/dashboard/dashboard.component').then(
            (m) => m.DeveloperDashboardComponent,
          ),
      },
      {
        path: 'marketplace',
        title: 'nav.marketplace',
        loadComponent: () =>
          import('./features/billing/marketplace/marketplace.component').then(
            (m) => m.MarketplaceComponent,
          ),
      },
      // API gateway (scoped to the active organization)
      {
        path: 'apis',
        title: 'nav.apis',
        canActivate: [permissionGuard('upstream:read')],
        loadComponent: () =>
          import('./features/gateway/upstream-apis.page').then((m) => m.UpstreamApisPage),
      },
      {
        path: 'api-keys',
        title: 'nav.api_keys',
        canActivate: [permissionGuard('apikey:read')],
        loadComponent: () => import('./features/gateway/api-keys.page').then((m) => m.ApiKeysPage),
      },
      {
        path: 'endpoint-policies',
        title: 'nav.endpoint_policies',
        canActivate: [permissionGuard('upstream:read')],
        loadComponent: () =>
          import('./features/gateway/endpoint-policies.page').then((m) => m.EndpointPoliciesPage),
      },
      {
        path: 'firewall',
        title: 'nav.firewall',
        canActivate: [permissionGuard('firewall:read')],
        data: { scope: 'org' },
        loadComponent: () =>
          import('./features/admin/firewall/firewall.component').then((m) => m.FirewallComponent),
      },
      {
        path: 'playground',
        title: 'nav.playground',
        loadComponent: () =>
          import('./features/gateway/playground.page').then((m) => m.PlaygroundPage),
      },
      {
        path: 'live-logs',
        title: 'nav.live_logs',
        canActivate: [permissionGuard('usage:read')],
        loadComponent: () =>
          import('./features/observability/live-logs.page').then((m) => m.LiveLogsComponent),
      },
      {
        path: 'webhooks',
        title: 'nav.webhooks',
        loadComponent: () =>
          import('./features/webhooks/endpoints/webhooks.component').then(
            (m) => m.WebhooksComponent,
          ),
      },
      {
        path: 'invoices',
        title: 'nav.invoices',
        loadComponent: () =>
          import('./features/billing/invoices/invoices.component').then((m) => m.InvoicesComponent),
      },
      {
        path: 'profile',
        title: 'nav.profile',
        loadComponent: () =>
          import('./features/identity/profile/profile.component').then((m) => m.ProfileComponent),
      },
      {
        path: 'alerts',
        title: 'nav.alerts',
        loadComponent: () =>
          import('./features/observability/alerts/alerts.component').then((m) => m.AlertsComponent),
      },
      {
        path: 'teams',
        title: 'nav.teams',
        canActivate: [permissionGuard('member:read')],
        loadComponent: () =>
          import('./features/identity/teams/teams.component').then((m) => m.TeamsComponent),
      },
      {
        path: 'tracing',
        title: 'nav.tracing',
        canActivate: [permissionGuard('usage:read')],
        loadComponent: () =>
          import('./features/observability/tracing/tracing.component').then(
            (m) => m.TracingComponent,
          ),
      },
      {
        path: 'activity',
        title: 'nav.activity',
        canActivate: [permissionGuard('audit:read')],
        data: { scope: 'org' },
        loadComponent: () =>
          import('./features/admin/audit-logs/audit-logs.component').then(
            (m) => m.AuditLogsComponent,
          ),
      },
      {
        path: 'support-tickets',
        title: 'nav.support',
        loadComponent: () =>
          import('./features/support/tickets/support-tickets.component').then(
            (m) => m.SupportTicketsComponent,
          ),
      },
      {
        path: 'billing-calculator',
        title: 'nav.billing_calculator',
        loadComponent: () =>
          import('./features/billing/billing-calculator/billing-calculator.component').then(
            (m) => m.BillingCalculatorComponent,
          ),
      },

      // Admin Portal Routes (Protected by AdminGuard)
      {
        path: 'admin/dashboard',
        title: 'nav.admin_dashboard',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/admin-dashboard/admin-dashboard.component').then(
            (m) => m.AdminDashboardComponent,
          ),
      },
      {
        path: 'admin/users',
        title: 'nav.admin_users',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/users/users.component').then((m) => m.AdminUsersComponent),
      },
      {
        path: 'admin/organizations',
        title: 'nav.admin_organizations',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/organizations/organizations.component').then(
            (m) => m.AdminOrganizationsComponent,
          ),
      },
      {
        path: 'admin/billing',
        title: 'nav.admin_billing',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/customer-billing/customer-billing.component').then(
            (m) => m.AdminCustomerBillingComponent,
          ),
      },
      {
        path: 'admin/products',
        title: 'nav.admin_products',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/products/products.component').then(
            (m) => m.AdminProductsComponent,
          ),
      },
      {
        path: 'admin/coupons',
        title: 'nav.admin_coupons',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/coupons/coupons.component').then((m) => m.AdminCouponsComponent),
      },
      {
        path: 'admin/firewall',
        title: 'nav.admin_firewall',
        canActivate: [adminGuard],
        data: { scope: 'platform' },
        loadComponent: () =>
          import('./features/admin/firewall/firewall.component').then((m) => m.FirewallComponent),
      },
      {
        path: 'admin/audit-logs',
        title: 'nav.admin_audit',
        canActivate: [adminGuard],
        data: { scope: 'platform' },
        loadComponent: () =>
          import('./features/admin/audit-logs/audit-logs.component').then(
            (m) => m.AuditLogsComponent,
          ),
      },
    ],
  },

  {
    path: '**',
    title: 'notfound.title',
    loadComponent: () =>
      import('./features/public/not-found.component').then((m) => m.NotFoundComponent),
  },
];
