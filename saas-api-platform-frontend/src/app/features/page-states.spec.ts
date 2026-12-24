import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { AuthService } from '../core/services/auth.service';
import { ConfirmService } from '../core/services/confirm.service';
import { RealtimeSocketService } from '../core/services/realtime-socket.service';
import { ToastService } from '../core/services/toast.service';
import { TranslationService } from '../core/services/translation.service';
import { AdminDashboardComponent } from './admin/admin-dashboard/admin-dashboard.component';
import { AuditLogsComponent } from './admin/audit-logs/audit-logs.component';
import { AdminCouponsComponent } from './admin/coupons/coupons.component';
import { AdminCustomerBillingComponent } from './admin/customer-billing/customer-billing.component';
import { AdminPaymentsComponent } from './admin/customer-billing/payments.component';
import { FirewallComponent } from './admin/firewall/firewall.component';
import { AdminOrganizationsComponent } from './admin/organizations/organizations.component';
import { AdminProductsComponent } from './admin/products/products.component';
import { AdminUsersComponent } from './admin/users/users.component';
import { BillingCalculatorComponent } from './billing/billing-calculator/billing-calculator.component';
import { InvoicesComponent } from './billing/invoices/invoices.component';
import { MarketplaceComponent } from './billing/marketplace/marketplace.component';
import { ApiKeysPage } from './gateway/api-keys.page';
import { EndpointPoliciesPage } from './gateway/endpoint-policies.page';
import { PlaygroundPage } from './gateway/playground.page';
import { UpstreamApisPage } from './gateway/upstream-apis.page';
import { ProfileComponent } from './identity/profile/profile.component';
import { TeamsComponent } from './identity/teams/teams.component';
import { AlertsComponent } from './observability/alerts/alerts.component';
import { DeveloperDashboardComponent } from './observability/dashboard/dashboard.component';
import { TracingComponent } from './observability/tracing/tracing.component';
import { SupportTicketsComponent } from './support/tickets/support-tickets.component';
import { WebhooksComponent } from './webhooks/endpoints/webhooks.component';

const PAGE = { content: [], totalElements: 0, totalPages: 0, summary: {} };
const REPORT = { totalRevenue: 0, totalSpent: 0, activeSubscriptions: [], recentInvoices: [] };
const TRAFFIC = { timeSeries: [], topEndpoints: [] };
const QUOTE = { subtotalUsd: 0, discountUsd: 0, vatUsd: 0, totalUsd: 0, tierBreakdown: [] };

const TEAM = { name: 'Acme', slug: 'acme', members: [] };
const MONTH = { periodStart: '2026-12-01', periodEnd: '2027-01-01', items: [], vat: 0 };

/** Every page that shows data: what it says when there is none, and the answers that mean so. */
const PAGES: [Type<unknown>, string, ...unknown[]][] = [
  [AuditLogsComponent, 'admin.no_logs', PAGE],
  [AdminCouponsComponent, 'coupons.empty', []],
  [AdminCustomerBillingComponent, 'admin.no_plans', PAGE],
  [AdminDashboardComponent, '$0.00', REPORT],
  [AdminProductsComponent, 'products.empty', []],
  [AdminUsersComponent, 'admin.no_users', PAGE],
  [AlertsComponent, 'alerts.empty', []],
  [ApiKeysPage, 'keys.empty', [], []],
  [BillingCalculatorComponent, '$0.00', QUOTE],
  [DeveloperDashboardComponent, '$0.00', {}, TRAFFIC, REPORT],
  [EndpointPoliciesPage, 'policies.empty', [], []],
  [FirewallComponent, 'firewall.empty', []],
  [InvoicesComponent, 'dashboard.no_invoices', MONTH, PAGE],
  [AdminOrganizationsComponent, 'orgs.empty', PAGE],
  [AdminPaymentsComponent, 'pay.none_open', PAGE],
  [MarketplaceComponent, 'market.empty', [], []],
  [PlaygroundPage, 'pg.no_apis', []],
  [ProfileComponent, 'profile.full_name', { fullName: '' }],
  [SupportTicketsComponent, 'support.empty', PAGE],
  [TeamsComponent, 'teams.th_member', TEAM],
  [TracingComponent, 'tracing.empty', []],
  [UpstreamApisPage, 'apis.empty_title', []],
  [WebhooksComponent, 'wh.empty', []],
];

const toast = {
  success: jest.fn(),
  error: jest.fn(),
  failure: jest.fn(),
  reason: () => 'Try later',
};
const notification$ = new Subject<unknown>();
let http: HttpTestingController;

beforeEach(() => {
  jest.clearAllMocks();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      {
        provide: AuthService,
        useValue: {
          can: () => true,
          currentUser: signal({ fullName: 'Dev' }),
          organization: signal({ id: 'o-1', slug: 'acme' }),
        },
      },
      { provide: ConfirmService, useValue: { ask: () => Promise.resolve(true) } },
      { provide: RealtimeSocketService, useValue: { connect: jest.fn(), notification$ } },
      { provide: ToastService, useValue: toast },
      { provide: TranslationService, useValue: { t: (k: string) => k, currentLang: () => 'en' } },
    ],
  });
  http = TestBed.inject(HttpTestingController);
});

/** Which buttons the invoices page offers; without an answer it still shows the invoices. */
const isOptions = (request: TestRequest) => request.request.url.endsWith('/payments/options');
/** What the page is waiting for, apart from that. */
const waiting = () =>
  http.match(() => true).filter((request) => !request.cancelled && !isOptions(request));

function refuse(request: TestRequest, detail = 'Try later'): void {
  request.flush({ detail, message: detail }, { status: 503, statusText: 'Unavailable' });
}

/** The page after its first answer, which carries `data`. */
function show<T>(page: Type<T>, ...data: unknown[]): ComponentFixture<T> {
  const fixture = TestBed.createComponent(page);
  fixture.detectChanges();
  waiting().forEach((request, i) => request.flush({ data: data[i] }));
  fixture.detectChanges();
  return fixture;
}

describe('Every page with data', () => {
  it.each(PAGES.map(([page, empty, ...none]) => [page.name, page, empty, none] as const))(
    '%s never calls "still loading" or "could not load" empty, and can try again',
    (_name, page, empty, none) => {
      const fixture = TestBed.createComponent(page);
      const count = (id: string) =>
        fixture.nativeElement.querySelectorAll(`[data-testid="${id}"]`).length;
      const text = () => fixture.nativeElement.textContent as string;

      fixture.detectChanges();
      expect(count('loading')).toBeGreaterThan(0);
      expect(text()).not.toContain(empty);

      const requests = waiting();
      expect(requests.length).toBeGreaterThan(0);
      // forkJoin gives up on the others at the first failure.
      requests.forEach((request) => request.cancelled || refuse(request));
      fixture.detectChanges();
      expect(count('loading')).toBe(0);
      expect(count('load-failed')).toBeGreaterThan(0);
      expect(text()).toContain('Try later');
      expect(text()).not.toContain(empty);

      fixture.nativeElement
        .querySelectorAll('[data-testid="load-failed"] button')
        .forEach((button: HTMLButtonElement) => button.click());
      const again = waiting();
      expect(again).toHaveLength(requests.length);
      again.forEach((request, i) => request.flush({ data: none[i] }));
      fixture.detectChanges();
      expect(count('load-failed')).toBe(0);
      expect(text()).toContain(empty);
    },
  );
});

describe('A click that the server refuses', () => {
  const rule = { id: 'r-1', ruleType: 'DENY', cidrIp: '203.0.113.7', isActive: true };
  const product = { id: 'p-1', code: 'PRO', name: 'Pro', planType: 'FIXED', basePrice: 9 };
  const webhook = {
    id: 'w-1',
    targetUrl: 'https://acme.test/hook',
    events: '*',
    status: 'ACTIVE',
    failedEvents: 0,
  };
  const cases: [string, () => ComponentFixture<unknown>, (page: never) => unknown][] = [
    [
      'switching a firewall rule off',
      () => show(FirewallComponent, [rule]),
      (page: FirewallComponent) => page.toggleRule(rule as never),
    ],
    [
      'deleting a firewall rule',
      () => show(FirewallComponent, [rule]),
      (page: FirewallComponent) => page.deleteRule(rule as never),
    ],
    [
      'withdrawing a plan',
      () => show(AdminProductsComponent, [product]),
      (page: AdminProductsComponent) => page['withdraw'](product as never),
    ],
    [
      'pausing a webhook',
      () => show(WebhooksComponent, [webhook]),
      (page: WebhooksComponent) => page['toggle'](webhook as never),
    ],
  ];

  it.each(cases)('%s says so', async (_name, open, click) => {
    const fixture = open();
    const done = click(fixture.componentInstance as never);
    await Promise.resolve();
    refuse(waiting()[0]);
    await done;
    expect(toast.failure).toHaveBeenCalledWith(
      expect.objectContaining({ status: 503 }),
      expect.any(String),
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('a trace that cannot be opened says so instead of showing the previous one', () => {
    const trace = { traceId: 'req-1', httpMethod: 'GET', endpoint: '/rates', httpStatus: 200 };
    const fixture = TestBed.createComponent(TracingComponent);
    fixture.detectChanges();
    waiting()[0].flush({ data: [trace, { ...trace, traceId: 'req-2' }] });
    waiting()[0].flush({ data: { ...trace, totalDurationMs: 10, spans: [] } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('TRACE: req-1');

    fixture.nativeElement.querySelectorAll('.space-y-2 button')[1].click();
    refuse(waiting()[0]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid=load-failed]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('TRACE: req-1');
  });
});

describe('A double click', () => {
  const cases: [string, () => ComponentFixture<unknown>, (page: never) => void][] = [
    [
      'on a new ticket',
      () => show(SupportTicketsComponent, { content: [], summary: {} }),
      (page: SupportTicketsComponent) => {
        page.form.title = 'Slow';
        page.form.description = 'Since noon';
        page.createTicket();
      },
    ],
    [
      'on a reply',
      () => show(SupportTicketsComponent, { content: [], summary: {} }),
      (page: SupportTicketsComponent) => {
        page.commentDrafts['t-1'] = 'Any news?';
        page.postComment('t-1');
      },
    ],
    [
      'on a new webhook',
      () => show(WebhooksComponent, []),
      (page: WebhooksComponent) =>
        page.save({ targetUrl: 'https://acme.test/hook', events: 'invoice.paid' }),
    ],
    [
      'on a new alert',
      () => show(AlertsComponent, []),
      (page: AlertsComponent) => page.saveAlert(),
    ],
    [
      'on a new firewall rule',
      () => show(FirewallComponent, []),
      (page: FirewallComponent) => {
        page.newCidr = '203.0.113.7';
        void page.createRule();
      },
    ],
    ['on a new API key', () => show(ApiKeysPage, [], []), (page: ApiKeysPage) => page.save()],
    [
      'on a new product',
      () => show(AdminProductsComponent, []),
      (page: AdminProductsComponent) =>
        page['save']({ code: 'PRO', name: 'Pro', planType: 'FIXED' } as never),
    ],
    [
      'on a new coupon',
      () => show(AdminCouponsComponent, []),
      (page: AdminCouponsComponent) => {
        page.newCode = 'TET';
        page.createCoupon();
      },
    ],
    [
      'on an invitation',
      () => show(TeamsComponent, TEAM),
      (page: TeamsComponent) => {
        page.inviteEmail = 'new@acme.test';
        page.sendInvite();
      },
    ],
    [
      'on the invoice of last month',
      () => show(InvoicesComponent, { content: [], totalElements: 0, totalPages: 1 }),
      (page: InvoicesComponent) => page.generateInvoiceNow(),
    ],
  ];

  it.each(cases)('%s sends it once', (_name, open, click) => {
    const page = open().componentInstance as never;
    click(page);
    click(page);
    const sent = waiting();
    expect(sent.map((request) => request.request.method)).toEqual(['POST']);
    // Refused: the button works again.
    refuse(sent[0]);
    click(page);
    expect(waiting()).toHaveLength(1);
  });
});

describe('Forms and lists', () => {
  it('a new firewall rule starts empty', () => {
    // A rule somebody saves without reading must not lock a whole network out.
    expect(show(FirewallComponent, []).componentInstance.newCidr).toBe('');
  });

  it('the playground starts with an API that is on', () => {
    const api = { id: 'a-1', slug: 'paused', name: 'Paused', isActive: false };
    const fixture = show(PlaygroundPage, [
      api,
      { ...api, id: 'a-2', slug: 'live', isActive: true },
    ]);
    const menu = fixture.nativeElement.querySelector('app-load-state select') as HTMLSelectElement;
    expect([...menu.options].map((option) => option.value)).toEqual(['live']);
    expect(fixture.nativeElement.textContent).toContain('/gw/acme/live');

    const none = show(PlaygroundPage, [api]);
    expect(none.nativeElement.textContent).toContain('pg.no_apis');
  });

  it('reads the invoices page by page', () => {
    const invoice = { id: 'i-1', invoiceNumber: 'INV-1', status: 'PAID', amount: 5, createdAt: 0 };
    const page = { content: [invoice], totalElements: 12, totalPages: 3 };
    const fixture = TestBed.createComponent(InvoicesComponent);
    fixture.detectChanges();
    const answer = () => {
      // The bill of this month so far is loaded next to the list, once.
      const request = waiting().find((r) => r.request.params.has('page'))!;
      request.flush({ data: page });
      fixture.detectChanges();
      return request.request.params.toString();
    };
    expect(answer()).toBe('page=0&size=10');
    expect(fixture.nativeElement.textContent).toContain('INV-1');
    fixture.componentInstance.onPageChange(2);
    expect(answer()).toBe('page=2&size=10');
    // Another size starts over: page 3 of ten rows is not page 3 of twenty.
    fixture.componentInstance.onPageSizeChange(20);
    expect(answer()).toBe('page=0&size=20');
  });

  it('filters the audit log by action and text, from the first page', () => {
    const log = { id: 'l-1', action: 'OLD_CODE', resourceType: 'USER', createdAt: 0 };
    const page = { content: [log], totalElements: 30, totalPages: 3 };
    const fixture = show(AuditLogsComponent, page);
    // The mock translates nothing, as for a code that is no longer written.
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('OLD_CODE');
    const logs = fixture.componentInstance;
    logs.currentPage.set(2);
    logs.action = 'LOGIN';
    logs.query = ' dev@acme.test ';
    logs.search();
    const [found] = waiting();
    const params = found.request.params;
    expect(['page', 'action', 'search'].map((name) => params.get(name))).toEqual([
      '0',
      'LOGIN',
      'dev@acme.test',
    ]);
    found.flush({ data: { content: [], totalElements: 0, totalPages: 0 } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('admin.no_logs_found');
    logs.onPageChange(1);
    expect(waiting()[0].request.params.get('action')).toBe('LOGIN');
  });

  it('shows an organization what happened in it, without the names of platform staff', () => {
    const fixture = TestBed.createComponent(AuditLogsComponent);
    fixture.componentRef.setInput('scope', 'org');
    fixture.detectChanges();
    const [request] = waiting();
    expect(request.request.url).toMatch(/\/audit-logs\/organization$/);
    const log = {
      id: 'l-1',
      action: 'ORGANIZATION_SUSPENDED',
      resourceType: 'ORGANIZATION',
      userEmail: null,
      createdAt: '2026-12-01T00:00:00Z',
    };
    request.flush({ data: { content: [log], totalElements: 1, totalPages: 1 } });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('tbody').textContent).toContain('activity.platform');
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('nav.activity');
  });

  it('shows a reply from support without a reload, and keeps the draft', () => {
    const ticket = { id: 't-1', code: 'TCK-1', status: 'OPEN', category: 'BILLING', comments: [] };
    const fixture = show(SupportTicketsComponent, { content: [ticket], summary: { OPEN: 1 } });
    fixture.componentInstance.commentDrafts['t-1'] = 'One more thing';
    notification$.next({});
    const comments = [
      { id: 'c-1', authorEmail: null, fromStaff: true, body: 'Fixed at noon', createdAt: 0 },
    ];
    waiting()[0].flush({ data: { content: [{ ...ticket, comments }], summary: { OPEN: 1 } } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Fixed at noon');
    expect(fixture.componentInstance.commentDrafts['t-1']).toBe('One more thing');
  });
});
