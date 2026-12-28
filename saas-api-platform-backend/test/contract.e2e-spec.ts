import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { VietQrRules } from '../src/modules/billing/domain/vietqr.rules';
import { EmailActions } from '../src/modules/identity/application/email-actions.service';
import { buildOpenApiDocument } from '../src/shared/http/openapi';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { comparedAnswers } from './contract-check';
import { createAdminAndLogin, createTestApp, resetDatabase, subscribedLastMonth } from './helpers';
import { startUpstreamStub, UpstreamStub } from './upstream-stub';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
type Answers = Record<string, { content?: Record<string, unknown> }>;

/**
 * Calls every operation with real data, one organization from the first test to the last.
 * contract-setup.ts compares each answer with the OpenAPI document, the source of the types in
 * the console and the portal; the last test finds operations that were left out.
 */
describe('OpenAPI contract (e2e)', () => {
  const password = 'Secret123';
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  let upstream: UpstreamStub;
  let owner: ReturnType<typeof as>;
  let admin: ReturnType<typeof as>;
  let slug: string;

  /** Calls the API with a token and returns the `data` of the answer, which must be a success. */
  const as = (token: string, cookie = '') => {
    return async (method: Method, path: string, body?: object) => {
      const res = await http[method](`/api/v1/${path}`)
        .set('Authorization', `Bearer ${token}`)
        .set('Cookie', cookie)
        .send(body);
      if (res.status >= 300)
        throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(res.body)}`);
      return res.body.data;
    };
  };

  /** Signs in or up, or continues a session; the refresh token travels in the cookie. */
  const session = async (path: string, body: object, cookie = '', token = '') => {
    const res = await http
      .post(`/api/v1/auth/${path}`)
      .set('Cookie', cookie)
      .set('Authorization', `Bearer ${token}`)
      .send(body);
    if (res.status >= 300) throw new Error(`${path}: ${res.status} ${JSON.stringify(res.body)}`);
    return {
      token: res.body.data.accessToken as string,
      cookie: String(res.headers['set-cookie']).split(';')[0],
      userId: res.body.data.userId as string,
      organization: res.body.data.organization as { id: string; slug: string; role: string },
    };
  };
  const register = (name: string) =>
    session('register', { email: `${name}@contract.test`, password, fullName: name });

  beforeAll(async () => {
    upstream = await startUpstreamStub();
    ({ app, prisma } = await createTestApp());
    http = request(app.getHttpServer());
    await resetDatabase(prisma);
    const first = await register('owner');
    owner = as(first.token);
    slug = first.organization.slug;
    admin = as(await createAdminAndLogin(app, prisma));
  });

  afterAll(async () => {
    await app.close();
    await upstream.close();
  });

  it('covers accounts and sessions', async () => {
    await http.get('/api/v1/auth/oauth').expect(200);
    const start = await register('person');
    let person = await session('login', { email: 'person@contract.test', password });
    person = await session('refresh-token', {}, person.cookie);
    await as(person.token)('get', 'auth/me');
    await as(person.token)('get', 'users/me');
    await as(person.token)('put', 'users/me', { fullName: 'Someone Else' });
    const change = { currentPassword: password, newPassword: 'Secret456' };
    person = await session('change-password', change, person.cookie, person.token);
    await as(person.token, person.cookie)('post', 'auth/logout');

    const users = await admin('get', 'users?search=person');
    expect(users.content).toHaveLength(1);
    await admin('patch', `users/${start.userId}/status`, { status: 'LOCKED' });
    await admin('patch', `users/${start.userId}/status`, { status: 'ACTIVE' });
  });

  it('covers organizations and their members', async () => {
    const email = 'member@contract.test';
    let boss = await register('boss');
    const { id: organizationId } = await as(boss.token)('post', 'organizations', { name: 'Two' });
    boss = await session('switch-organization', { organizationId }, boss.cookie, boss.token);
    await as(boss.token)('get', 'organizations');
    await as(boss.token)('patch', 'organizations/current', { name: 'Second' });

    // One invitation stays open: its row has no user yet.
    await as(boss.token)('post', 'teams/invite', { email: 'later@contract.test', role: 'VIEWER' });
    const invited = await as(boss.token)('post', 'teams/invite', { email, role: 'VIEWER' });
    let member = await register('member');
    const token = app.get(EmailActions).testMailbox.get(`INVITE:${email}`)!;
    await as(member.token)('post', 'auth/accept-invitation', { token });
    member = await session('switch-organization', { organizationId }, member.cookie, member.token);
    await as(boss.token)('patch', `teams/members/${invited.id}/role`, { role: 'ADMIN' });
    const team = await as(boss.token)('get', 'teams');
    expect(team.members).toHaveLength(3);
    const open = team.members.find((m: { status: string }) => m.status !== 'ACTIVE');
    await as(boss.token)('delete', `teams/members/${open.id}`);
    await as(boss.token)('post', 'teams/transfer-ownership', { memberId: invited.id });
    boss = await session('refresh-token', {}, boss.cookie);
    await as(boss.token)('post', 'teams/leave');

    const reason = 'Unpaid invoices';
    await admin('patch', `admin/organizations/${organizationId}/status`, {
      suspended: true,
      reason,
    });
    const suspended = await admin('get', 'admin/organizations?suspended=true');
    expect(suspended.content).toMatchObject([{ id: organizationId, suspendedReason: reason }]);
    await admin('patch', `admin/organizations/${organizationId}/status`, { suspended: false });
    await admin('get', 'admin/organizations');
  });

  it('covers the gateway and its rules', async () => {
    const api = await owner('post', 'upstream-apis', {
      slug: 'crm',
      name: 'CRM',
      baseUrl: `${upstream.baseUrl}/crm`,
    });
    await owner('patch', `upstream-apis/${api.id}`, { description: 'Customers', timeoutMs: 5000 });
    await owner('get', `upstream-apis/${api.id}`);
    const spare = await owner('post', 'upstream-apis', {
      slug: 'spare',
      name: 'Spare',
      description: 'Deleted again',
      baseUrl: upstream.baseUrl,
      cacheTtlSeconds: 60,
      rateLimitPerMinute: 100,
    });
    await owner('get', 'upstream-apis');
    await owner('delete', `upstream-apis/${spare.id}`);

    const policy = await owner('post', 'endpoint-policies', {
      upstreamApiId: api.id,
      endpointPath: '/customers/**',
    });
    await owner('get', 'endpoint-policies');
    await owner('post', 'endpoint-policies/mask-preview', { payload: '{"email":"a@b.vn"}' });

    const key = await owner('post', 'api-keys', { keyName: 'contract', allowedApis: ['crm'] });
    await owner('patch', `api-keys/${key.id}`, { keyName: 'renamed', ipWhitelist: '127.0.0.1' });
    const call = (path: string) =>
      http.get(`/gw/${slug}/crm/${path}`).set('X-API-KEY', key.apiKey as string);
    await call('customers/1').expect(200);
    await call('nothing').expect(404);
    await owner('patch', `endpoint-policies/${policy.id}/toggle`);
    await owner('delete', `endpoint-policies/${policy.id}`);
    await owner('get', 'api-keys');
    await owner('patch', `api-keys/${key.id}/toggle`);
    await owner('delete', `api-keys/${key.id}`);

    const rule = { ruleType: 'DENY', cidrIp: '198.51.100.0/24', description: 'Test range' };
    for (const [who, path] of [
      [owner, 'firewall'],
      [admin, 'platform/firewall'],
    ] as const) {
      const { id } = await who('post', path, rule);
      await who('post', path, { ruleType: 'DENY', cidrIp: '203.0.113.7' });
      await who('get', path);
      await who('patch', `${path}/${id}/toggle`);
      await who('delete', `${path}/${id}`);
    }
    const usage = await owner('get', 'usage/summary');
    expect(usage.totalRequests).toBe(2);
  });

  it('covers plans, invoices and payments', async () => {
    const plan = { basePrice: 10, planType: 'TIERED', rateLimitPerMinute: 60 };
    const product = await admin('post', 'products', { ...plan, name: 'Pro' });
    await admin('put', `products/${product.id}`, { ...plan, name: 'Pro', description: 'Tiers' });
    await owner('get', `products/${product.id}`);
    await owner('get', 'products');
    const coupon = { code: 'CONTRACT', discountType: 'PERCENTAGE', discountValue: 10 };
    await admin('post', 'coupons', coupon);
    await admin('post', 'coupons', { ...coupon, code: 'ENDS', expiresAt: '2099-01-01T00:00:00Z' });
    await admin('get', 'coupons');
    await owner('post', 'coupons/validate', { code: 'CONTRACT', originalPrice: 10 });
    await owner('post', 'billing/quote', {
      planType: 'TIERED',
      basePriceUsd: 49,
      requestsUsed: 15_000,
      couponCode: 'CONTRACT',
    });

    await owner('post', `subscriptions/${product.id}`, { couponCode: 'CONTRACT' });
    const [held] = await owner('get', 'subscriptions/me');
    await admin('get', 'subscriptions/admin');
    await owner('get', 'invoices/estimate');
    await owner('get', 'invoices/usage/daily');
    await subscribedLastMonth(prisma);
    await owner('get', 'payments/options');
    const wrong = await owner('post', 'invoices/generate');
    await admin('post', `invoices/${wrong.id}/cancel`, { reason: 'Wrong plan' });
    const invoice = await owner('post', 'invoices/generate');
    await owner('get', 'invoices/me');
    await admin('get', 'invoices/admin');
    await owner('get', 'invoices/export/csv');
    await owner('get', `invoices/${invoice.id}/pdf`);

    // Without a bank account there is a sandbox and nothing to send money to.
    const transfer = await owner('get', `payments/vietqr/${invoice.id}`);
    expect(transfer.sandbox).toBe(true);
    expect(transfer).not.toHaveProperty('accountNumber');
    expect(transfer).not.toHaveProperty('qrImageUrl');
    const body = JSON.stringify({
      transactionReference: 'FT-SHORT',
      amount: invoice.amountVnd - 1,
      content: invoice.invoiceNumber,
    });
    await http
      .post('/api/v1/payments/vietqr/callback')
      .set('Content-Type', 'application/json')
      .set('X-Signature', VietQrRules.sign(body, process.env.PAYMENT_WEBHOOK_SECRET!))
      .send(body)
      .expect(200);
    await prisma.paymentTransaction.create({
      data: { transactionReference: 'FT-UNKNOWN', amount: 1, status: 'REVIEW_REQUIRED' },
    });
    const waiting = await admin('get', 'payments/admin');
    expect(waiting.content).toHaveLength(2);
    for (const { id } of waiting.content)
      await admin('post', `payments/admin/${id}/resolve`, { action: 'REFUND', note: 'Too little' });
    await owner('post', `payments/sandbox/vietqr/${invoice.id}/simulate`);
    await admin('get', 'payments/admin?view=ALL');
    await owner('post', `subscriptions/${held.id}/cancel`);
    await owner('get', 'subscriptions/me');
  });

  it('covers webhooks', async () => {
    const hook = await owner('post', 'webhooks', {
      targetUrl: `${upstream.baseUrl}/lab/upload`,
      events: 'invoice.paid',
    });
    await owner('patch', `webhooks/${hook.id}`, { events: 'invoice.paid,usage.alert' });
    await owner('post', `webhooks/${hook.id}/rotate-secret`);
    await owner('post', `webhooks/${hook.id}/test`);
    await prisma.webhookOutbox.create({
      data: {
        endpointId: hook.id,
        eventType: 'invoice.paid',
        payload: { example: true },
        attempts: 8,
        failedAt: new Date(),
      },
    });
    const [listed] = await owner('get', 'webhooks/me');
    expect(listed.failedEvents).toBe(1);
    await owner('get', `webhooks/${hook.id}/failed`);
    await owner('post', `webhooks/${hook.id}/replay`);
    await owner('get', `webhooks/${hook.id}/logs`);
  });

  it('covers traffic, alerts, notifications and the audit log', async () => {
    for (const path of [
      'analytics/overview',
      'analytics/mongo-summary',
      'reports/developer/dashboard',
    ])
      await owner('get', path);
    await owner('post', 'analytics/anomalies/detect', { latenciesMs: [20, 22, 19, 21, 20, 480] });
    await admin('get', 'reports/admin/dashboard');
    const traces = await owner('get', 'traces');
    expect(traces).toHaveLength(2);
    for (const { traceId } of traces) await owner('get', `traces/${traceId}/waterfall`);

    const alert = await owner('post', 'alerts', { thresholdPercentage: 80, channel: 'IN_APP' });
    await owner('get', 'alerts');
    await owner('post', `alerts/${alert.id}/test`);
    const { unreadCount } = await owner('get', 'notifications/unread-count');
    expect(unreadCount).toBeGreaterThan(0);
    const inbox = await owner('get', 'notifications/me');
    await owner('patch', `notifications/${inbox.content[0].id}/read`);
    await owner('get', 'notifications/me');
    await owner('post', 'notifications/read-all');
    await owner('delete', `alerts/${alert.id}`);

    const trail = await owner('get', 'audit-logs/organization?size=50');
    expect(trail.content.length).toBeGreaterThan(10);
    await admin('get', 'audit-logs?size=100');
  });

  it('covers support tickets as the customer and the staff see them', async () => {
    const { id } = await owner('post', 'support-tickets', {
      title: 'Calls are refused',
      description: 'Every call gets 429 since this morning.',
      priority: 'HIGH',
    });
    await owner('get', 'support-tickets');
    await admin('patch', `support-tickets/${id}/transition`, { status: 'IN_PROGRESS' });
    await admin('post', `support-tickets/${id}/comments`, { body: 'Internal', isInternal: true });
    await admin('post', `support-tickets/${id}/comments`, { body: 'We look into it.' });
    await owner('post', `support-tickets/${id}/comments`, { body: 'Thank you.' });
    await admin('patch', `support-tickets/${id}/transition`, { status: 'RESOLVED' });
    await admin('get', 'support-tickets');
    await owner('get', 'support-tickets');
  });

  it('covers the health checks', async () => {
    await http.get('/api/v1/live').expect(200);
    await http.get('/api/v1/public/status').expect(200);
    // 503 when Redis is not there; the answer is the same.
    const { status } = await http.get('/api/v1/health');
    expect([200, 503]).toContain(status);
  });

  it('describes the answer of every operation, and has compared one of each', () => {
    const undocumented: string[] = [];
    const notCompared: string[] = [];
    for (const [path, item] of Object.entries(buildOpenApiDocument(app).paths))
      for (const [method, operation] of Object.entries(item)) {
        const name = `${method.toUpperCase()} ${path}`;
        const answers = Object.entries(operation.responses as Answers);
        const success = answers.filter(([status]) => status.startsWith('2'));
        if (!success.some(([status, { content }]) => status === '204' || content))
          undocumented.push(name);
        const json = answers.filter(([, { content }]) => content?.['application/json']);
        if (json.length > 0 && !json.some(([status]) => comparedAnswers.has(`${name} ${status}`)))
          notCompared.push(name);
      }
    expect(undocumented).toEqual([]);
    expect(notCompared).toEqual([]);
  });
});
