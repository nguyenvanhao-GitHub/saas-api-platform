import { Routes } from '@angular/router';
import { authGuard, adminGuard, guestGuard, permissionGuard } from './core/guards/auth.guard';
import { AuthLayoutComponent } from './layouts/auth-layout/auth-layout.component';
import { MainLayoutComponent } from './layouts/main-layout/main-layout.component';

export const routes: Routes = [
  // Public Status Page (Unauthenticated)
  {
    path: 'status',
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
        canActivate: [guestGuard],
        loadComponent: () =>
          import('./features/auth/login/login.component').then((m) => m.LoginComponent),
      },
      {
        path: 'forgot-password',
        loadComponent: () =>
          import('./features/auth/recovery.component').then((m) => m.RecoveryComponent),
      },
      {
        path: 'register',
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
      // Shows nothing. The organization switcher passes through it to rebuild a page.
      { path: 'switching-organization', children: [] },
      // Developer Portal Routes
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/observability/dashboard/dashboard.component').then(
            (m) => m.DeveloperDashboardComponent,
          ),
      },
      {
        path: 'marketplace',
        loadComponent: () =>
          import('./features/billing/marketplace/marketplace.component').then(
            (m) => m.MarketplaceComponent,
          ),
      },
      // API gateway (scoped to the active organization)
      {
        path: 'apis',
        canActivate: [permissionGuard('upstream:read')],
        loadComponent: () =>
          import('./features/gateway/upstream-apis.page').then((m) => m.UpstreamApisPage),
      },
      {
        path: 'api-keys',
        canActivate: [permissionGuard('apikey:read')],
        loadComponent: () => import('./features/gateway/api-keys.page').then((m) => m.ApiKeysPage),
      },
      {
        path: 'endpoint-policies',
        canActivate: [permissionGuard('upstream:read')],
        loadComponent: () =>
          import('./features/gateway/endpoint-policies.page').then((m) => m.EndpointPoliciesPage),
      },
      {
        path: 'firewall',
        canActivate: [permissionGuard('firewall:read')],
        data: { scope: 'org' },
        loadComponent: () =>
          import('./features/admin/firewall/firewall.component').then((m) => m.FirewallComponent),
      },
      {
        path: 'playground',
        loadComponent: () =>
          import('./features/gateway/playground.page').then((m) => m.PlaygroundPage),
      },
      {
        path: 'live-logs',
        canActivate: [permissionGuard('usage:read')],
        loadComponent: () =>
          import('./features/observability/live-logs.page').then((m) => m.LiveLogsComponent),
      },
      {
        path: 'webhooks',
        loadComponent: () =>
          import('./features/webhooks/endpoints/webhooks.component').then(
            (m) => m.WebhooksComponent,
          ),
      },
      {
        path: 'invoices',
        loadComponent: () =>
          import('./features/billing/invoices/invoices.component').then((m) => m.InvoicesComponent),
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/identity/profile/profile.component').then((m) => m.ProfileComponent),
      },
      {
        path: 'alerts',
        loadComponent: () =>
          import('./features/observability/alerts/alerts.component').then((m) => m.AlertsComponent),
      },
      {
        path: 'teams',
        canActivate: [permissionGuard('member:read')],
        loadComponent: () =>
          import('./features/identity/teams/teams.component').then((m) => m.TeamsComponent),
      },
      {
        path: 'tracing',
        canActivate: [permissionGuard('usage:read')],
        loadComponent: () =>
          import('./features/observability/tracing/tracing.component').then(
            (m) => m.TracingComponent,
          ),
      },
      {
        path: 'support-tickets',
        loadComponent: () =>
          import('./features/support/tickets/support-tickets.component').then(
            (m) => m.SupportTicketsComponent,
          ),
      },
      {
        path: 'billing-calculator',
        loadComponent: () =>
          import('./features/billing/billing-calculator/billing-calculator.component').then(
            (m) => m.BillingCalculatorComponent,
          ),
      },

      // Admin Portal Routes (Protected by AdminGuard)
      {
        path: 'admin/dashboard',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/admin-dashboard/admin-dashboard.component').then(
            (m) => m.AdminDashboardComponent,
          ),
      },
      {
        path: 'admin/users',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/users/users.component').then((m) => m.AdminUsersComponent),
      },
      {
        path: 'admin/billing',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/customer-billing/customer-billing.component').then(
            (m) => m.AdminCustomerBillingComponent,
          ),
      },
      {
        path: 'admin/products',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/products/products.component').then(
            (m) => m.AdminProductsComponent,
          ),
      },
      {
        path: 'admin/coupons',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/coupons/coupons.component').then((m) => m.AdminCouponsComponent),
      },
      {
        path: 'admin/firewall',
        canActivate: [adminGuard],
        data: { scope: 'platform' },
        loadComponent: () =>
          import('./features/admin/firewall/firewall.component').then((m) => m.FirewallComponent),
      },
      {
        path: 'admin/audit-logs',
        canActivate: [adminGuard],
        loadComponent: () =>
          import('./features/admin/audit-logs/audit-logs.component').then(
            (m) => m.AdminAuditLogsComponent,
          ),
      },
    ],
  },

  // Fallback Wildcard
  { path: '**', redirectTo: 'login' },
];
