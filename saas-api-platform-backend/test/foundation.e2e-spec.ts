import { ConfigService } from '@nestjs/config';
import { TOTP, Secret } from 'otpauth';
import { randomUUID } from 'crypto';
import { MonthlyInvoicer } from '../src/modules/billing/application/monthly-invoicer';
import { closedBillingPeriod } from '../src/modules/billing/domain/pricing.rules';
import { UsageReconciler } from '../src/modules/gateway/application/usage-reconciler.service';
import { LogRetention } from '../src/modules/observability/application/log-retention.service';
import { createServer, IncomingHttpHeaders } from 'http';
import { AddressInfo } from 'net';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { VietQrRules } from '../src/modules/billing/domain/vietqr.rules';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { RedisService } from '../src/shared/redis/redis.service';
import { signWebhook } from '../src/modules/webhooks/infrastructure/webhook-dispatcher';
import {
  createAdminAndLogin,
  createTestApp,
  registerAndLogin,
  resetDatabase,
  subscribedLastMonth,
} from './helpers';

describe('Foundation (e2e, real PostgreSQL + Redis)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    http = request(app.getHttpServer());
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('platform', () => {
    it('binds administrator sessions to TOTP enrollment and rejects code replay', async () => {
      const config = app.get(ConfigService);
      const email = 'mfa@test.local';
      const oldToken = await createAdminAndLogin(app, prisma, email);
      const admin = await prisma.user.findUniqueOrThrow({ where: { email } });
      const secret = new Secret({ size: 20 });
      const otp = new TOTP({ secret });
      // Nest gives the validated startup environment priority over config.set().
      // Change only the seed map to simulate restarting the server with a rotated key.
      let keys = JSON.stringify({ [admin.id]: secret.base32 });
      const get = config.get.bind(config);
      const source = jest
        .spyOn(config, 'get')
        .mockImplementation((key, fallback) =>
          key === 'ADMIN_TOTP_SECRETS' ? keys : get(key, fallback),
        );
      try {
        const login = (token?: string) =>
          http.post('/api/v1/auth/login').send({ email, password: 'Admin1234', otp: token });
        const me = (token: string) =>
          http.get('/api/v1/auth/me').set('Authorization', 'Bearer ' + token);
        await me(oldToken).expect(401);
        expect((await login().expect(401)).body.code).toBe('MFA_REQUIRED');
        const code = otp.generate();
        const ok = await login(code).expect(200);
        await me(ok.body.data.accessToken).expect(200);
        expect((await login(code).expect(401)).body.code).toBe('MFA_INVALID');
        const refresh = (cookie: unknown) =>
          http.post('/api/v1/auth/refresh-token').set('Cookie', String(cookie).split(';')[0]);
        const rotated = await refresh(ok.headers['set-cookie']).expect(200);
        await me(rotated.body.data.accessToken).expect(200);
        keys = JSON.stringify({ [admin.id]: new Secret({ size: 20 }).base32 });
        await me(rotated.body.data.accessToken).expect(401);
        await refresh(rotated.headers['set-cookie']).expect(401);
      } finally {
        source.mockRestore();
      }
    });

    it('reports real dependency health', async () => {
      const res = await http.get('/api/v1/health').expect(200);
      const db = res.body.data.components.find(
        (c: { category: string }) => c.category === 'DATABASE',
      );
      expect(db.status).toBe('OPERATIONAL');
    });

    it('serves the public status contract', async () => {
      const res = await http.get('/api/v1/public/status').expect(200);
      expect(['ALL_SYSTEMS_OPERATIONAL', 'DEGRADED_PERFORMANCE', 'MAJOR_OUTAGE']).toContain(
        res.body.data.overallStatus,
      );
      expect(res.body.data.servicesCount).toBe(res.body.data.services.length);
      expect(res.body.data.uptimeSeconds).toBeGreaterThanOrEqual(0);
    });

    it('is secure by default: routes without @Public need a token', async () => {
      const res = await http.get('/api/v1/users/me').expect(401);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body).toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
    });

    it('returns RFC 7807 validation errors and rejects unknown fields', async () => {
      const weak = await http
        .post('/api/v1/auth/register')
        .send({ email: 'weak@test.local', password: '123', fullName: 'Weak' })
        .expect(400);
      expect(weak.body.code).toBe('VALIDATION_FAILED');
      expect(weak.body.errors.join(' ')).toContain('Mật khẩu');

      await http
        .post('/api/v1/auth/register')
        .send({ email: 'x@test.local', password: 'Secret123', fullName: 'X', role: 'ADMIN' })
        .expect(400);
    });
  });

  describe('identity', () => {
    it('answers 413 for a body over 1 MB and 400 for one it cannot read', async () => {
      const send = (body: string) =>
        http
          .post('/api/v1/auth/login')
          .set('Content-Type', 'application/json')
          .set('Accept-Language', 'en')
          .send(body);
      const large = await send(JSON.stringify({ email: 'a'.repeat(1024 * 1024) })).expect(413);
      expect(large.body).toMatchObject({
        code: 'PAYLOAD_TOO_LARGE',
        detail: 'The request body is too large (1 MB at most)',
      });
      await send('{"email":').expect(400);
    });

    it('never exposes password hashes; refresh token only travels in an httpOnly cookie', async () => {
      const reg = await http
        .post('/api/v1/auth/register')
        .send({ email: 'Dev@Test.local', password: 'Secret123', fullName: 'Dev' })
        .expect(201);
      const { accessToken } = reg.body.data;
      expect(reg.body.data.refreshToken).toBeUndefined();
      const cookie = String(reg.headers['set-cookie']).split(';')[0];
      expect(cookie).toMatch(/^refresh_token=/);

      const me = await http
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect(me.body.data.email).toBe('dev@test.local');
      expect(me.body.data.passwordHash).toBeUndefined();

      // The opaque refresh token is useless as a bearer token.
      await http
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${cookie.split('=')[1]}`)
        .expect(401);

      const refreshed = await http
        .post('/api/v1/auth/refresh-token')
        .set('Cookie', cookie)
        .expect(200);
      expect(refreshed.body.data.accessToken).toEqual(expect.any(String));
    });

    it('keeps the session when two tabs refresh with the same cookie', async () => {
      const login = await http
        .post('/api/v1/auth/register')
        .send({ email: 'tabs@test.local', password: 'Secret123', fullName: 'Tabs' })
        .expect(201);
      const shared = String(login.headers['set-cookie']).split(';')[0];

      // Tab A rotates the cookie; tab B's request was already on its way with the old one.
      const tabA = await http.post('/api/v1/auth/refresh-token').set('Cookie', shared).expect(200);
      const rotated = String(tabA.headers['set-cookie']).split(';')[0];
      const tabB = await http.post('/api/v1/auth/refresh-token').set('Cookie', shared).expect(200);
      expect(tabB.body.data.accessToken).toEqual(expect.any(String));
      expect(tabB.headers['set-cookie']).toBeUndefined();

      // The rotated cookie still works: nobody was logged out.
      const later = await http
        .post('/api/v1/auth/refresh-token')
        .set('Cookie', rotated)
        .expect(200);
      const current = String(later.headers['set-cookie']).split(';')[0];

      // Past the grace period, replaying an old cookie is theft: the family is revoked.
      await new Promise((resolve) => setTimeout(resolve, 1_200));
      await http.post('/api/v1/auth/refresh-token').set('Cookie', shared).expect(401);
      await http.post('/api/v1/auth/refresh-token').set('Cookie', current).expect(401);
    });

    it('answers 204, not an error, when there is no session to restore', async () => {
      const res = await http.post('/api/v1/auth/refresh-token').expect(204);
      expect(res.body).toEqual({});
    });

    it('revokes the access token on logout', async () => {
      const token = await registerAndLogin(app, 'logout@test.local');
      await http.post('/api/v1/auth/logout').set('Authorization', `Bearer ${token}`).expect(200);
      await http.get('/api/v1/users/me').set('Authorization', `Bearer ${token}`).expect(401);
    });

    it('prevents a user from changing members of another organization (IDOR)', async () => {
      const owner = await registerAndLogin(app, 'owner@test.local');
      const outsider = await registerAndLogin(app, 'outsider@test.local');

      const invited = await http
        .post('/api/v1/teams/invite')
        .set('Authorization', `Bearer ${owner}`)
        .send({ email: 'member@test.local', role: 'VIEWER' })
        .expect(201);

      await http
        .patch(`/api/v1/teams/members/${invited.body.data.id}/role`)
        .set('Authorization', `Bearer ${outsider}`)
        .send({ role: 'ADMIN' })
        .expect(404);

      await http
        .patch(`/api/v1/teams/members/${invited.body.data.id}/role`)
        .set('Authorization', `Bearer ${owner}`)
        .send({ role: 'DEVELOPER' })
        .expect(200);
    });
  });

  describe('administration', () => {
    it('locks an account out of every session, and lets it back in with a new login', async () => {
      const admin = await createAdminAndLogin(app, prisma);
      const session = await http
        .post('/api/v1/auth/register')
        .send({ email: 'abuse@test.local', password: 'Secret123', fullName: 'Abuse' })
        .expect(201);
      const cookie = String(session.headers['set-cookie']).split(';')[0];
      const { accessToken, userId } = session.body.data;
      const setStatus = (id: string, status: string, token = admin) =>
        http
          .patch(`/api/v1/users/${id}/status`)
          .set('Authorization', `Bearer ${token}`)
          .set('Accept-Language', 'en')
          .send({ status });
      const login = () =>
        http
          .post('/api/v1/auth/login')
          .set('Accept-Language', 'en')
          .send({ email: 'abuse@test.local', password: 'Secret123' });

      await setStatus(userId, 'LOCKED', accessToken).expect(403);
      await setStatus(userId, 'BANNED').expect(400);
      const locked = await setStatus(userId, 'LOCKED').expect(200);
      expect(locked.body.message).toBe('Account abuse@test.local locked');
      expect(locked.body.data).toMatchObject({ status: 'LOCKED' });
      expect(locked.body.data.passwordHash).toBeUndefined();
      // Locking twice changes nothing and is recorded once.
      await setStatus(userId, 'LOCKED').expect(200);

      const me = () => http.get('/api/v1/users/me').set('Authorization', `Bearer ${accessToken}`);
      const refresh = () => http.post('/api/v1/auth/refresh-token').set('Cookie', cookie);
      await me().expect(401);
      await refresh().expect(401);
      expect((await login().expect(401)).body.detail).toBe('This account is locked');

      await setStatus(userId, 'ACTIVE').expect(200);
      await me().expect(401);
      await login().expect(200);

      const audit = await prisma.auditLog.findMany({
        where: { resourceId: userId, action: { startsWith: 'USER_' } },
        orderBy: { createdAt: 'asc' },
      });
      expect(audit.map((entry) => [entry.action, entry.userEmail])).toEqual([
        ['USER_LOCKED', 'admin@test.local'],
        ['USER_UNLOCKED', 'admin@test.local'],
      ]);
      const self = await prisma.user.findUniqueOrThrow({ where: { email: 'admin@test.local' } });
      await setStatus(self.id, 'LOCKED').expect(403);
    });

    it('finds customers, their plans and their invoices, for administrators only', async () => {
      const admin = await createAdminAndLogin(app, prisma);
      const token = await registerAndLogin(app, 'buyer@acme.test');
      await registerAndLogin(app, 'other@test.local');
      const get = (path: string, as = admin) =>
        http.get(`/api/v1/${path}`).set('Authorization', `Bearer ${as}`);
      const product = await http
        .post('/api/v1/products')
        .set('Authorization', `Bearer ${admin}`)
        .send({ name: 'Pro', basePrice: 10, planType: 'FIXED', rateLimitPerMinute: 60 })
        .expect(201);
      await http
        .post(`/api/v1/subscriptions/${product.body.data.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(201);
      await subscribedLastMonth(prisma);
      await http
        .post('/api/v1/invoices/generate')
        .set('Authorization', `Bearer ${token}`)
        .expect(201);

      const found = await get('users?search=ACME').expect(200);
      expect(found.body.data.content.map((user: { email: string }) => user.email)).toEqual([
        'buyer@acme.test',
      ]);
      for (const [path, open, closed] of [
        ['subscriptions/admin', 'ACTIVE', 'CANCELLED'],
        ['invoices/admin', 'PENDING', 'PAID'],
      ]) {
        const all = await get(`${path}?status=${open}`).expect(200);
        expect(all.body.data).toMatchObject({
          totalElements: 1,
          content: [
            {
              status: open,
              user: { email: 'buyer@acme.test' },
              organization: { name: "Test User's workspace" },
            },
          ],
        });
        expect((await get(`${path}?status=${closed}`)).body.data.totalElements).toBe(0);
        await get(`${path}?status=ANY`).expect(400);
        await get(path, token).expect(403);
        // By the name, the slug or the owner of the customer, in any case.
        for (const [search, hits] of [
          ['BUYER@acme', 1],
          ['workspace', 1],
          ['other@', 0],
        ])
          expect((await get(`${path}?search=${search}`)).body.data.totalElements).toBe(hits);
      }
      const invoice = await prisma.invoice.findFirstOrThrow();
      const byNumber = await get(`invoices/admin?search=${invoice.invoiceNumber.toLowerCase()}`);
      expect(byNumber.body.data.totalElements).toBe(1);
    });

    it('deletes old logs and keeps what proves a bill', async () => {
      await registerAndLogin(app, 'logs@test.local');
      const { id: userId } = await prisma.user.findFirstOrThrow();
      const { id: organizationId } = await prisma.organization.findFirstOrThrow();
      const endpoint = await prisma.webhookEndpoint.create({
        data: { organizationId, userId, targetUrl: 'https://hooks.test', secretKey: 's' },
      });
      const now = new Date();
      const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 3600_000);
      for (const [name, age] of [
        ['old', 31],
        ['new', 29],
      ] as const) {
        const at = daysAgo(age);
        await prisma.requestTrace.create({
          data: {
            traceId: name,
            spanId: 's',
            serviceName: 'gateway',
            endpoint: '/x',
            httpMethod: 'GET',
            httpStatus: 200,
            durationMs: 1,
            timestamp: at,
          },
        });
        await prisma.webhookDeliveryLog.create({
          data: { endpointId: endpoint.id, eventType: name, payload: '{}', createdAt: at },
        });
        const event = { endpointId: endpoint.id, payload: {} };
        await prisma.webhookOutbox.createMany({
          data: [
            { ...event, eventType: `${name} sent`, sentAt: at, nextAttempt: at },
            { ...event, eventType: `${name} failed`, failedAt: at, nextAttempt: at },
            { ...event, eventType: `${name} waiting`, attempts: 4, nextAttempt: at },
          ],
        });
        await prisma.usageEvent.create({
          data: {
            requestId: name,
            organizationId,
            upstreamApiId: randomUUID(),
            occurredAt: daysAgo(400),
            httpStatus: 200,
            cached: false,
            state: 'DELIVERED',
          },
        });
      }
      await prisma.notification.createMany({
        data: [89, 91].map((age) => ({
          userId,
          title: `${age} days`,
          content: '',
          createdAt: daysAgo(age),
        })),
      });
      const audits = await prisma.auditLog.count();

      await expect(app.get(LogRetention).run(now)).resolves.toEqual({
        request_traces: 1,
        webhook_delivery_logs: 1,
        webhook_outbox: 2,
        notifications: 1,
      });

      expect((await prisma.requestTrace.findMany()).map((row) => row.traceId)).toEqual(['new']);
      expect((await prisma.webhookDeliveryLog.findMany()).map((row) => row.eventType)).toEqual([
        'new',
      ]);
      const waiting = await prisma.webhookOutbox.findMany({ orderBy: { eventType: 'asc' } });
      expect(waiting.map((row) => row.eventType)).toEqual([
        'new failed',
        'new sent',
        'new waiting',
        'old waiting',
      ]);
      expect((await prisma.notification.findMany()).map((row) => row.title)).toEqual(['89 days']);
      expect(await prisma.usageEvent.count()).toBe(2);
      expect(await prisma.auditLog.count()).toBe(audits);
    });
  });

  it('lets the administrator search the audit log, and nobody else read it', async () => {
    const customer = await registerAndLogin(app, 'audited@test.local');
    const admin = await createAdminAndLogin(app, prisma);
    const list = (query: string, token = admin) =>
      http.get(`/api/v1/audit-logs${query}`).set('Authorization', `Bearer ${token}`);

    const found = await list('?action=REGISTER&search=AUDITED@test').expect(200);
    expect(found.body.data).toMatchObject({
      totalElements: 1,
      content: [{ action: 'REGISTER', userEmail: 'audited@test.local' }],
    });
    const none = await list('?action=WEBHOOK_REPLAY').expect(200);
    expect(none.body.data).toMatchObject({ totalElements: 0, content: [] });
    await list('?action=NOPE').expect(400);
    await list('', customer).expect(403);
  });

  describe('support tickets', () => {
    it('enforces workflow permissions, ownership and valid transitions', async () => {
      const customer = await registerAndLogin(app, 'customer@test.local');
      const stranger = await registerAndLogin(app, 'stranger@test.local');
      const admin = await createAdminAndLogin(app, prisma);

      const created = await http
        .post('/api/v1/support-tickets')
        .set('Authorization', `Bearer ${customer}`)
        .send({
          title: 'Gateway returns 429',
          description: 'Burst limit too low',
          priority: 'URGENT',
        })
        .expect(201);
      const ticketId = created.body.data.id;
      expect(new Date(created.body.data.slaResponseDueAt).getTime()).toBeGreaterThan(Date.now());

      await http
        .patch(`/api/v1/support-tickets/${ticketId}/transition`)
        .set('Authorization', `Bearer ${customer}`)
        .send({ status: 'IN_PROGRESS' })
        .expect(403);

      await http
        .post(`/api/v1/support-tickets/${ticketId}/comments`)
        .set('Authorization', `Bearer ${stranger}`)
        .send({ body: 'Not my ticket' })
        .expect(404);

      await http
        .patch(`/api/v1/support-tickets/${ticketId}/transition`)
        .set('Authorization', `Bearer ${admin}`)
        .send({ status: 'IN_PROGRESS' })
        .expect(200);

      const invalid = await http
        .patch(`/api/v1/support-tickets/${ticketId}/transition`)
        .set('Authorization', `Bearer ${admin}`)
        .send({ status: 'OPEN' })
        .expect(422);
      expect(invalid.body.code).toBe('TICKET_INVALID_TRANSITION');

      const list = await http
        .get('/api/v1/support-tickets')
        .set('Authorization', `Bearer ${stranger}`)
        .expect(200);
      expect(list.body.data.totalElements).toBe(0);
    });

    it('shows internal notes to staff and never to the customer', async () => {
      const customer = await registerAndLogin(app, 'customer@test.local');
      const admin = await createAdminAndLogin(app, prisma);
      const ticket = await http
        .post('/api/v1/support-tickets')
        .set('Authorization', `Bearer ${customer}`)
        .send({ title: 'Gateway returns 429', description: 'Burst limit too low' })
        .expect(201);
      for (const body of [{ body: 'We are looking into it' }, { body: 'VIP', isInternal: true }]) {
        await http
          .post(`/api/v1/support-tickets/${ticket.body.data.id}/comments`)
          .set('Authorization', `Bearer ${admin}`)
          .send(body)
          .expect(201);
      }
      const comments = async (token: string) => {
        const list = await http
          .get('/api/v1/support-tickets')
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
        return list.body.data.content[0].comments.map((c: { body: string }) => c.body);
      };
      expect(await comments(customer)).toEqual(['We are looking into it']);
      expect(await comments(admin)).toEqual(['We are looking into it', 'VIP']);

      // One reply, so one notification: the note must not even show that it exists.
      const bell = await http
        .get('/api/v1/notifications/me')
        .set('Authorization', `Bearer ${customer}`)
        .set('Accept-Language', 'en')
        .expect(200);
      expect(bell.body.data.content).toHaveLength(1);
      expect(bell.body.data.content[0].content).toContain('"Gateway returns 429"');
      expect(bell.body.data.content[0]).not.toHaveProperty('emailNextAt');
    });

    it('is shared with the owner, and tells each side when the other acts', async () => {
      const owner = await registerAndLogin(app, 'owner@test.local');
      const { organizationId } = await prisma.teamMember.findFirstOrThrow({
        where: { user: { email: 'owner@test.local' } },
      });
      await registerAndLogin(app, 'dev@test.local');
      const dev = await prisma.user.findUniqueOrThrow({ where: { email: 'dev@test.local' } });
      await prisma.teamMember.create({
        data: {
          organizationId,
          userId: dev.id,
          invitedEmail: dev.email,
          role: 'DEVELOPER',
          status: 'ACTIVE',
        },
      });
      const login = await http
        .post('/api/v1/auth/login')
        .send({ email: dev.email, password: 'Secret123' })
        .expect(200);
      const session = await http
        .post('/api/v1/auth/switch-organization')
        .set('Authorization', `Bearer ${login.body.data.accessToken}`)
        .set('Cookie', String(login.headers['set-cookie']).split(';')[0])
        .send({ organizationId })
        .expect(200);
      const member = session.body.data.accessToken;
      const admin = await createAdminAndLogin(app, prisma);
      const call = (token: string, method: 'get' | 'post' | 'patch', path: string, body?: object) =>
        http[method](`/api/v1/${path}`)
          .set('Authorization', `Bearer ${token}`)
          .set('Accept-Language', 'en')
          .send(body);
      const bell = async (token: string) => {
        const { body } = await call(token, 'get', 'notifications/me').expect(200);
        return body.data.content.map((n: { title: string }) => n.title.replace(/ITSM\S+/, 'X'));
      };

      const opened = await call(member, 'post', 'support-tickets', {
        title: 'Key rejected',
        description: 'Since this morning',
      }).expect(201);
      const id = opened.body.data.id;
      expect(await bell(admin)).toEqual(['New support ticket X']);
      const seenByOwner = await call(owner, 'get', 'support-tickets').expect(200);
      expect(seenByOwner.body.data.content[0]).toMatchObject({
        requesterEmail: 'dev@test.local',
        nextStatuses: [],
      });

      await call(admin, 'post', `support-tickets/${id}/comments`, { body: 'Try now' }).expect(201);
      const status = { status: 'RESOLVED' };
      await call(admin, 'patch', `support-tickets/${id}/transition`, status).expect(200);
      expect(await bell(member)).toEqual(['Ticket X is resolved', 'New reply on ticket X']);
      await call(owner, 'post', `support-tickets/${id}/comments`, { body: 'Still' }).expect(201);
      expect((await bell(admin))[0]).toBe('The customer replied on ticket X');
      const reopened = await call(admin, 'get', 'support-tickets?status=IN_PROGRESS').expect(200);
      expect(reopened.body.data.content[0]).toMatchObject({
        id,
        resolvedAt: null,
        organizationName: expect.any(String),
        assigneeEmail: 'admin@test.local',
      });

      // The author has left: the answer goes to the owner.
      await prisma.teamMember.deleteMany({ where: { organizationId, userId: dev.id } });
      await call(admin, 'post', `support-tickets/${id}/comments`, { body: 'Fixed' }).expect(201);
      expect((await bell(owner))[0]).toBe('New reply on ticket X');
    });

    it('applies simultaneous changes one after the other', async () => {
      const customer = await registerAndLogin(app, 'customer@test.local');
      const admin = await createAdminAndLogin(app, prisma);
      const post = (path: string, token: string, body: object) =>
        http
          .post(`/api/v1/support-tickets${path}`)
          .set('Authorization', `Bearer ${token}`)
          .send(body);
      const ticket = await post('', customer, { title: 't', description: 'd' }).expect(201);
      const { id } = ticket.body.data;
      const move = (status: string) =>
        http
          .patch(`/api/v1/support-tickets/${id}/transition`)
          .set('Authorization', `Bearer ${admin}`)
          .send({ status });
      await move('RESOLVED').expect(200);
      await Promise.all([
        move('CLOSED'),
        post(`/${id}/comments`, customer, { body: 'one' }).expect(201),
        move('CLOSED'),
        post(`/${id}/comments`, customer, { body: 'two' }).expect(201),
      ]);
      // Each step in the trail starts where the one before it ended.
      const trail = await prisma.auditLog.findMany({
        where: { action: 'TICKET_STATUS_CHANGED', resourceId: id },
        orderBy: { createdAt: 'asc' },
      });
      const steps = trail.map(({ description }) => description!.split(': ')[1].split(' -> '));
      steps.slice(1).forEach(([from], i) => expect(from).toBe(steps[i][1]));
      const { status } = await prisma.supportTicket.findUniqueOrThrow({ where: { id } });
      expect(steps.at(-1)![1]).toBe(status);
    });

    it('shows late tickets as late, and answers a title that is too long with 400', async () => {
      const customer = await registerAndLogin(app, 'customer@test.local');
      const open = (title: string) =>
        http
          .post('/api/v1/support-tickets')
          .set('Authorization', `Bearer ${customer}`)
          .send({ title, description: 'Burst limit too low' });
      await open('x'.repeat(201)).expect(400);
      await open('   ').expect(400);
      await open('x'.repeat(200)).expect(201);
      const late = async () => {
        const list = await http
          .get('/api/v1/support-tickets')
          .set('Authorization', `Bearer ${customer}`)
          .expect(200);
        return list.body.data.content[0].slaBreached;
      };
      expect(await late()).toBe(false);
      await prisma.supportTicket.updateMany({ data: { slaResponseDueAt: new Date(0) } });
      expect(await late()).toBe(true);
    });
  });

  describe('billing quote', () => {
    it('prices a tiered plan and says whether the coupon was applied', async () => {
      const admin = await createAdminAndLogin(app, prisma);
      await http
        .post('/api/v1/coupons')
        .set('Authorization', `Bearer ${admin}`)
        .send({ code: 'HALF', discountType: 'PERCENTAGE', discountValue: 50, maxUses: 10 })
        .expect(201);

      const quote = (couponCode?: string) =>
        http
          .post('/api/v1/billing/quote')
          .send({ planType: 'TIERED', basePriceUsd: 49, requestsUsed: 15000, couponCode })
          .expect(200);

      const withCoupon = await quote('half');
      expect(withCoupon.body.data).toMatchObject({
        subtotalUsd: 109,
        discountUsd: 54.5,
        appliedCouponCode: 'HALF',
      });

      const unknown = await quote('NOPE');
      expect(unknown.body.data.discountUsd).toBe(0);
      expect(unknown.body.data.appliedCouponCode).toBeNull();
    });
  });

  describe('product catalogue', () => {
    it('returns prices as numbers, also when served from the cache', async () => {
      const admin = await createAdminAndLogin(app, prisma, 'catalog-admin@test.local');
      await http
        .post('/api/v1/products')
        .set('Authorization', `Bearer ${admin}`)
        .send({
          code: 'GROWTH',
          name: 'Growth',
          basePrice: 49.5,
          planType: 'TIERED',
          rateLimitPerMinute: 600,
        })
        .expect(201);

      const first = await http.get('/api/v1/products').expect(200);
      const cached = await http.get('/api/v1/products').expect(200);
      expect(first.body.data[0].basePrice).toBe(49.5);
      expect(cached.body.data[0].basePrice).toBe(49.5);
    });
  });

  describe('payments', () => {
    it('settles lost deliveries and issues one closed UTC month under concurrent requests', async () => {
      const reg = await http
        .post('/api/v1/auth/register')
        .send({
          email: 'period@test.local',
          password: 'Secret123',
          fullName: 'Period Test',
        })
        .expect(201);
      const auth = 'Bearer ' + reg.body.data.accessToken;
      const organizationId = reg.body.data.organization.id;
      const product = await prisma.apiProduct.create({
        data: { code: 'PERIOD', name: 'Period', planType: 'METERED', basePrice: 10 },
      });
      await http
        .post('/api/v1/subscriptions/' + product.id)
        .set('Authorization', auth)
        .expect(201);
      await subscribedLastMonth(prisma, organizationId);
      const { start, end } = closedBillingPeriod();
      const event = {
        organizationId,
        upstreamApiId: randomUUID(),
        httpStatus: 200,
        cached: false,
        occurredAt: start,
      };
      await prisma.usageEvent.createMany({
        data: [
          { ...event, requestId: 'lost' },
          { ...event, requestId: 'in-flight', occurredAt: new Date() },
          { ...event, requestId: 'delivered', state: 'DELIVERED' },
          { ...event, requestId: 'running-month', occurredAt: end, state: 'DELIVERED' },
          {
            ...event,
            requestId: 'previous',
            occurredAt: new Date(start.getTime() - 1),
            state: 'DELIVERED',
          },
          { ...event, requestId: 'foreign', organizationId: randomUUID(), state: 'DELIVERED' },
          { ...event, requestId: 'cached', cached: true, state: 'DELIVERED' },
          { ...event, requestId: 'cancelled', state: 'ABORTED' },
        ],
      });
      const issue = () => http.post('/api/v1/invoices/generate').set('Authorization', auth);
      await issue().expect(400);
      expect(await prisma.invoice.count()).toBe(0);
      await expect(app.get(UsageReconciler).run()).resolves.toBe(1);
      const state = async (requestId: string) =>
        (await prisma.usageEvent.findUniqueOrThrow({ where: { requestId } })).state;
      expect(await state('lost')).toBe('ABORTED');
      expect(await state('in-flight')).toBe('PENDING');
      const results = await Promise.all(Array.from({ length: 4 }, () => issue().expect(201)));
      expect(new Set(results.map((res) => res.body.data.id)).size).toBe(1);
      const saved = await prisma.invoice.findMany({ where: { organizationId } });
      expect(saved).toHaveLength(1);
      expect(saved[0].periodStart).toEqual(start);
      expect(saved[0].periodEnd).toEqual(end);
      expect(saved[0].breakdown).toMatchObject({ requests: 2 });
      expect(Number(saved[0].amountVnd)).toBe(279950);
    });

    it('bills a closed month after a cancellation, but not the gap before buying again', async () => {
      const product = await prisma.apiProduct.create({
        data: { code: 'PLAN', name: 'Plan', planType: 'FIXED', basePrice: 10 },
      });
      const { start, end } = closedBillingPeriod();
      const post = (token: string, path: string) =>
        http.post('/api/v1/' + path).set('Authorization', 'Bearer ' + token);

      // Cancelled this month: last month was still used, so it is still owed.
      const left = await registerAndLogin(app, 'left@test.local');
      const sub = await post(left, 'subscriptions/' + product.id).expect(201);
      await subscribedLastMonth(prisma);
      await post(left, 'subscriptions/' + sub.body.data.id + '/cancel').expect(200);
      const invoice = await post(left, 'invoices/generate').expect(201);
      expect(Number(invoice.body.data.amount)).toBe(11);

      // Cancelled before that month and bought again after it: nothing is owed for it.
      const back = await registerAndLogin(app, 'back@test.local');
      const old = await post(back, 'subscriptions/' + product.id).expect(201);
      const before = new Date(start.getTime() - 1);
      await prisma.subscription.update({
        where: { id: old.body.data.id },
        data: { status: 'CANCELLED', createdAt: before, cancelledAt: before },
      });
      await post(back, 'invoices/generate').expect(400);
      // Cancelling once more used to look like a cancellation made today.
      await post(back, 'subscriptions/' + old.body.data.id + '/cancel').expect(200);
      await post(back, 'invoices/generate').expect(400);
      const again = await post(back, 'subscriptions/' + product.id).expect(201);
      // A purchase of its own: the old one keeps the time it was held.
      expect(again.body.data.id).not.toBe(old.body.data.id);
      expect(new Date(again.body.data.createdAt).getTime()).toBeGreaterThanOrEqual(end.getTime());
      await post(back, 'invoices/generate').expect(400);
    });

    it('still bills the last month when a plan is cancelled and bought back this month', async () => {
      const product = await prisma.apiProduct.create({
        data: { code: 'BACK', name: 'Back', planType: 'FIXED', basePrice: 10 },
      });
      const token = await registerAndLogin(app, 'undo@test.local');
      const post = (path: string) =>
        http.post('/api/v1/' + path).set('Authorization', 'Bearer ' + token);
      const sub = await post('subscriptions/' + product.id).expect(201);
      await subscribedLastMonth(prisma);
      await post('subscriptions/' + sub.body.data.id + '/cancel').expect(200);
      await post('subscriptions/' + product.id).expect(201);
      const invoice = await post('invoices/generate').expect(201);
      expect(invoice.body.data.amount).toBe(11);
    });

    it('keeps one plan at a time and charges each for the time it was held', async () => {
      const product = (code: string, planType: string, basePrice: number) =>
        prisma.apiProduct.create({ data: { code, name: code, planType, basePrice } });
      const basic = await product('BASIC', 'METERED', 10);
      const pro = await product('PRO', 'TIERED', 30);
      const reg = await http
        .post('/api/v1/auth/register')
        .send({ email: 'switch@test.local', password: 'Secret123', fullName: 'Switch' })
        .expect(201);
      const organizationId = reg.body.data.organization.id;
      const auth = 'Bearer ' + reg.body.data.accessToken;
      const post = (path: string) => http.post('/api/v1/' + path).set('Authorization', auth);

      const first = await post('subscriptions/' + basic.id).expect(201);
      // Clicks on two plans at the same time still leave exactly one active.
      await Promise.all([1, 2, 3].map(() => post('subscriptions/' + pro.id).expect(201)));
      const plans = await prisma.subscription.findMany({ orderBy: { createdAt: 'asc' } });
      expect(plans.map(({ status, productId }) => [status, productId])).toEqual([
        ['CANCELLED', basic.id],
        ['ACTIVE', pro.id],
      ]);
      expect(plans[0].id).toBe(first.body.data.id);
      expect(plans[0].cancelledAt).toEqual(plans[1].createdAt);

      // Move the change to the middle of last month, and raise the price in the catalogue.
      const { start, end } = closedBillingPeriod();
      const middle = new Date((start.getTime() + end.getTime()) / 2);
      const update = (id: string, data: object) =>
        prisma.subscription.update({ where: { id }, data });
      await update(plans[0].id, { createdAt: new Date(start.getTime() - 1), cancelledAt: middle });
      await update(plans[1].id, { createdAt: middle });
      await prisma.apiProduct.updateMany({ data: { basePrice: 99 } });
      const call = (prefix: string, occurredAt: Date, count: number) =>
        prisma.usageEvent.createMany({
          data: Array.from({ length: count }, (_, n) => ({
            requestId: `${prefix}-${n}`,
            organizationId,
            upstreamApiId: randomUUID(),
            httpStatus: 200,
            cached: false,
            state: 'DELIVERED',
            occurredAt,
          })),
        });
      await call('early', new Date(middle.getTime() - 1), 900);
      await call('late', middle, 300);

      const invoice = await post('invoices/generate').expect(201);
      // 5 + 15 for the plans, and only calls 1,001 to 1,200 cost 0.005: 21 + 10% VAT.
      expect(invoice.body.data.amount).toBe(23.1);
      expect(invoice.body.data.breakdown.items).toMatchObject([
        { product: 'BASIC', share: 0.5, units: 900, basePrice: '10.00', subtotal: 5 },
        { product: 'PRO', share: 0.5, units: 300, basePrice: '30.00', subtotal: 16 },
      ]);
    });

    it('lets an administrator withdraw an unpaid invoice and issue a corrected one', async () => {
      const admin = await createAdminAndLogin(app, prisma);
      const token = await registerAndLogin(app, 'wrong@test.local');
      const product = await prisma.apiProduct.create({
        data: { code: 'WRONG', name: 'Wrong', planType: 'FIXED', basePrice: 10 },
      });
      const post = (as: string, path: string, body = {}) =>
        http
          .post('/api/v1/' + path)
          .set('Authorization', 'Bearer ' + as)
          .send(body);
      await post(token, 'subscriptions/' + product.id).expect(201);
      await subscribedLastMonth(prisma);
      const first = await post(token, 'invoices/generate').expect(201);
      const cancel = `invoices/${first.body.data.id}/cancel`;
      await post(token, cancel, { reason: 'I do not want to pay' }).expect(403);
      await post(admin, cancel, {}).expect(400);
      const withdrawn = await post(admin, cancel, { reason: 'Wrong price' }).expect(200);
      expect(withdrawn.body.data).toMatchObject({
        status: 'CANCELLED',
        cancelReason: 'Wrong price',
      });
      await post(admin, cancel, { reason: 'Again' }).expect(409);

      // Asking twice at once for the corrected one still gives a single invoice.
      const again = await Promise.all([1, 2].map(() => post(token, 'invoices/generate')));
      expect(again.map((res) => res.status)).toEqual([201, 201]);
      expect(again[0].body.data.id).toBe(again[1].body.data.id);
      expect(again[0].body.data.id).not.toBe(first.body.data.id);
      await expect(prisma.invoice.count({ where: { status: 'PENDING' } })).resolves.toBe(1);
    });

    it('gives a removed plan or coupon code back for a new one', async () => {
      const admin = await createAdminAndLogin(app, prisma);
      const as = (req: request.Test) => req.set('Authorization', 'Bearer ' + admin);
      const plan = { code: 'REUSED', name: 'X1', basePrice: 1, planType: 'FIXED' };
      const coupon = { code: 'REUSED', discountType: 'PERCENTAGE', discountValue: 5 };
      for (const [path, body] of [
        ['products', { ...plan, rateLimitPerMinute: 10 }],
        ['coupons', coupon],
      ] as const) {
        const first = await as(http.post('/api/v1/' + path))
          .send(body)
          .expect(201);
        await as(http.post('/api/v1/' + path))
          .send(body)
          .expect(409);
        await as(http.delete(`/api/v1/${path}/${first.body.data.id}`)).expect(204);
        await as(http.post('/api/v1/' + path))
          .send(body)
          .expect(201);
      }
    });

    it('issues the invoices of the closed month by itself, once per organization', async () => {
      const product = await prisma.apiProduct.create({
        data: { code: 'AUTO', name: 'Auto', planType: 'FIXED', basePrice: 10 },
      });
      const free = await prisma.apiProduct.create({
        data: { code: 'FREE', name: 'Free', planType: 'METERED', basePrice: 0 },
      });
      for (const [email, plan] of [
        ['auto1@test.local', product],
        ['auto2@test.local', product],
        ['auto3@test.local', free],
      ] as const) {
        const token = await registerAndLogin(app, email);
        await http
          .post('/api/v1/subscriptions/' + plan.id)
          .set('Authorization', 'Bearer ' + token)
          .expect(201);
      }
      await subscribedLastMonth(prisma);
      const redis = app.get(RedisService);
      await redis.delByPrefix('billing:invoiced:');
      const job = app.get(MonthlyInvoicer);
      await expect(job.run()).resolves.toEqual({ issued: 2, failed: 0 });
      await redis.delByPrefix('billing:invoiced:');
      await expect(job.run()).resolves.toEqual({ issued: 0, failed: 0 });
      const issued = await prisma.invoice.findMany({ include: { organization: true } });
      expect(issued).toHaveLength(2);
      for (const { userId, organization, createdBy } of issued)
        expect({ userId, createdBy }).toEqual({
          userId: organization.ownerId,
          createdBy: 'system',
        });
    });

    it('charges the price a coupon promised, and uses it once per plan bought', async () => {
      const admin = await createAdminAndLogin(app, prisma);
      await http
        .post('/api/v1/coupons')
        .set('Authorization', `Bearer ${admin}`)
        .send({ code: 'HALF', discountType: 'PERCENTAGE', discountValue: 50, maxUses: 1 })
        .expect(201);
      const product = await prisma.apiProduct.create({
        data: { code: 'GROWTH', name: 'Growth', planType: 'TIERED', basePrice: 49 },
      });
      const buy = (token: string, couponCode?: string) =>
        http
          .post('/api/v1/subscriptions/' + product.id)
          .set('Authorization', 'Bearer ' + token)
          .send({ couponCode });
      const uses = async () =>
        (await prisma.coupon.findFirstOrThrow({ where: { code: 'HALF' } })).timesUsed;

      const first = await registerAndLogin(app, 'first@test.local');
      const second = await registerAndLogin(app, 'second@test.local');
      // Four clicks at once are one purchase and one use of the coupon.
      const clicks = await Promise.all([1, 2, 3, 4].map(() => buy(first, 'half').expect(201)));
      expect(new Set(clicks.map((res) => res.body.data.id)).size).toBe(1);
      expect(clicks[0].body.data).toMatchObject({ couponCode: 'HALF', couponDiscountValue: 50 });
      expect(await uses()).toBe(1);
      expect(await prisma.notification.count({ where: { type: 'SUCCESS' } })).toBe(1);

      // No use left: the purchase is refused rather than made at full price.
      await buy(second, 'HALF').expect(400);
      expect(await prisma.subscription.count()).toBe(1);
      const trail = await prisma.auditLog.findMany({
        where: { resourceType: { in: ['COUPON', 'SUBSCRIPTION'] } },
        orderBy: { createdAt: 'asc' },
      });
      expect(trail.map((entry) => [entry.action, entry.description])).toEqual([
        ['COUPON_CREATED', 'HALF: -50%, 1 uses'],
        ['SUBSCRIPTION_CREATED', 'GROWTH, coupon HALF'],
      ]);

      // Deleting the coupon does not change a price that was already agreed.
      await prisma.coupon.updateMany({ data: { isDeleted: true } });
      await subscribedLastMonth(prisma);
      const invoice = await http
        .post('/api/v1/invoices/generate')
        .set('Authorization', 'Bearer ' + first)
        .expect(201);
      expect(invoice.body.data.amount).toBe(26.95); // 49 - 50% + 10% VAT
      expect(invoice.body.data.breakdown.items[0]).toMatchObject({
        subtotal: 49,
        discount: 24.5,
        couponCode: 'HALF',
      });
    });

    it('only settles signed bank callbacks, exactly once', async () => {
      const token = await registerAndLogin(app, 'payer@test.local');
      const product = await prisma.apiProduct.create({
        data: { code: 'FX_PRO', name: 'FX Pro', basePrice: 19.99, planType: 'FIXED' },
      });
      await http
        .post(`/api/v1/subscriptions/${product.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(201);
      await subscribedLastMonth(prisma);
      const invoice = await http
        .post('/api/v1/invoices/generate')
        .set('Authorization', `Bearer ${token}`)
        .expect(201);
      const { invoiceNumber, amount } = invoice.body.data;

      const payload = {
        transactionReference: 'FT26349000001',
        amount: VietQrRules.usdToVnd(Number(amount), 25450),
        content: `Thanh toan ${invoiceNumber}`,
      };
      const body = JSON.stringify(payload);

      await http
        .post('/api/v1/payments/vietqr/callback')
        .set('Content-Type', 'application/json')
        .send(body)
        .expect(401);

      const signature = VietQrRules.sign(body, process.env.PAYMENT_WEBHOOK_SECRET!);
      const first = await http
        .post('/api/v1/payments/vietqr/callback')
        .set('Content-Type', 'application/json')
        .set('X-Signature', signature)
        .send(body)
        .expect(200);
      expect(first.body.data).toMatchObject({ status: 'SUCCESS', duplicate: false });

      const replay = await http
        .post('/api/v1/payments/vietqr/callback')
        .set('Content-Type', 'application/json')
        .set('X-Signature', signature)
        .send(body)
        .expect(200);
      expect(replay.body.data.duplicate).toBe(true);

      expect(await prisma.paymentTransaction.count()).toBe(1);
      const paid = await prisma.invoice.findUniqueOrThrow({ where: { invoiceNumber } });
      expect(paid.status).toBe('PAID');
    });

    it('keeps a transfer that matches nothing until an administrator decides', async () => {
      const admin = await createAdminAndLogin(app, prisma);
      const token = await registerAndLogin(app, 'short@test.local');
      const product = await prisma.apiProduct.create({
        data: { code: 'SHORT', name: 'Short', planType: 'FIXED', basePrice: 10 },
      });
      const auth = (as: string) => 'Bearer ' + as;
      await http
        .post('/api/v1/subscriptions/' + product.id)
        .set('Authorization', auth(token))
        .expect(201);
      await subscribedLastMonth(prisma);
      const invoice = await http
        .post('/api/v1/invoices/generate')
        .set('Authorization', auth(token))
        .expect(201);
      const { id, invoiceNumber, amountVnd } = invoice.body.data;
      const bank = (transactionReference: string, amount: number, content: string) => {
        const body = JSON.stringify({ transactionReference, amount, content });
        return http
          .post('/api/v1/payments/vietqr/callback')
          .set('Content-Type', 'application/json')
          .set('X-Signature', VietQrRules.sign(body, process.env.PAYMENT_WEBHOOK_SECRET!))
          .send(body)
          .expect(200);
      };
      const short = await bank('FT-SHORT', amountVnd - 1, invoiceNumber);
      expect(short.body.data).toMatchObject({ status: 'REVIEW_REQUIRED', invoiceId: id });
      // More than DECIMAL(12,2) could hold, and no invoice number at all.
      const lost = await bank('FT-LOST', 12_345_678_901, 'chuyen tien');
      expect(lost.body.data).toMatchObject({ status: 'REVIEW_REQUIRED', invoiceId: '' });

      await http.get('/api/v1/payments/admin').set('Authorization', auth(token)).expect(403);
      const list = async () => {
        const res = await http
          .get('/api/v1/payments/admin')
          .set('Authorization', auth(admin))
          .expect(200);
        return res.body.data.content as { id: string; transactionReference: string }[];
      };
      const waiting = await list();
      expect(waiting).toMatchObject([
        { transactionReference: 'FT-LOST', memo: 'chuyen tien', invoice: null, organization: null },
        { transactionReference: 'FT-SHORT', invoice: { invoiceNumber, status: 'PENDING' } },
      ]);
      const resolve = (index: number, body: object) =>
        http
          .post(`/api/v1/payments/admin/${waiting[index].id}/resolve`)
          .set('Authorization', auth(admin))
          .send(body);
      await resolve(0, { action: 'APPLY' }).expect(400);
      await resolve(0, { action: 'REFUND', note: 'unknown sender' }).expect(200);
      const applied = await resolve(1, { action: 'APPLY' }).expect(200);
      expect(applied.body.data).toMatchObject({ status: 'APPLIED', invoice: { status: 'PAID' } });
      await resolve(1, { action: 'REFUND' }).expect(409);
      expect(await list()).toEqual([]);
    });
  });

  describe('languages', () => {
    it('answers messages and errors in the language of Accept-Language', async () => {
      const reg = await http
        .post('/api/v1/auth/register')
        .set('Accept-Language', 'zh-CN,zh;q=0.9')
        .send({ email: 'lang@acme.test', password: 'Secret123', fullName: 'Lang' })
        .expect(201);
      expect(reg.body.message).toBe('账户已创建');
      expect(reg.headers['content-language']).toBe('zh');
      expect(reg.headers.vary).toContain('Accept-Language');

      const wrong = await http
        .post('/api/v1/auth/login')
        .set('Accept-Language', 'ja-JP')
        .send({ email: 'lang@acme.test', password: 'Wrong1234' })
        .expect(401);
      expect(wrong.body.detail).toBe('メールアドレスまたはパスワードが正しくありません');

      // Field errors follow the language too; unsupported languages fall back to Vietnamese.
      const weak = await http
        .post('/api/v1/auth/register')
        .set('Accept-Language', 'ko')
        .send({ email: 'weak@acme.test', password: 'short', fullName: 'Weak' })
        .expect(400);
      expect(weak.body.detail).toBe('전송된 데이터가 올바르지 않습니다');
      expect(weak.body.errors).toContain(
        '비밀번호는 8~72자이며 영문자와 숫자를 각각 하나 이상 포함해야 합니다',
      );
      const fallback = await http
        .post('/api/v1/auth/login')
        .set('Accept-Language', 'fr-FR')
        .send({ email: 'lang@acme.test', password: 'Wrong1234' })
        .expect(401);
      expect(fallback.body.detail).toBe('Email hoặc mật khẩu không chính xác');
    });

    it('shows each notification in the language of whoever reads it', async () => {
      const admin = await createAdminAndLogin(app, prisma);
      const product = await http
        .post('/api/v1/products')
        .set('Authorization', `Bearer ${admin}`)
        .send({ name: 'Pro', basePrice: 10, planType: 'FIXED', rateLimitPerMinute: 60 })
        .expect(201);
      const token = await registerAndLogin(app, 'reader@acme.test');
      await http
        .post(`/api/v1/subscriptions/${product.body.data.id}`)
        .set('Authorization', `Bearer ${token}`)
        .set('Accept-Language', 'vi')
        .expect(201);

      const read = async (language: string) => {
        const res = await http
          .get('/api/v1/notifications/me')
          .set('Authorization', `Bearer ${token}`)
          .set('Accept-Language', language)
          .expect(200);
        return res.body.data.content[0] as { title: string; content: string };
      };
      expect((await read('vi')).title).toBe('Đăng ký gói API thành công');
      expect(await read('en')).toMatchObject({
        title: 'Subscribed to a plan',
        content: 'Your organization is now on the Pro plan.',
      });
      expect((await read('ja')).content).toBe('組織はProプランをご利用中です。');
    });
  });

  describe('webhooks', () => {
    it('refuses targets that point at internal addresses (SSRF)', async () => {
      const token = await registerAndLogin(app, 'hooks@test.local');
      const res = await http
        .post('/api/v1/webhooks')
        .set('Authorization', `Bearer ${token}`)
        .send({ targetUrl: 'http://169.254.169.254/latest/meta-data' })
        .expect(400);
      expect(res.body.detail).toContain('nội bộ');
    });

    it('delivers a signed subscription.created event to subscribed endpoints', async () => {
      const received: Array<{ headers: IncomingHttpHeaders; body: string }> = [];
      const receiver = createServer((req, res) => {
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', () => {
          received.push({ headers: req.headers, body });
          res.end('ok');
        });
      });
      await new Promise<void>((resolve) => receiver.listen(0, '127.0.0.1', resolve));
      const { port } = receiver.address() as AddressInfo;

      try {
        const admin = await createAdminAndLogin(app, prisma, 'hooks-admin@test.local');
        const product = await http
          .post('/api/v1/products')
          .set('Authorization', `Bearer ${admin}`)
          .send({
            code: 'HOOKS',
            name: 'Hooks',
            basePrice: 9,
            planType: 'FIXED',
            rateLimitPerMinute: 60,
          })
          .expect(201);

        const token = await registerAndLogin(app, 'hooks-user@test.local');
        const created = await http
          .post('/api/v1/webhooks')
          .set('Authorization', `Bearer ${token}`)
          .send({ targetUrl: `http://127.0.0.1:${port}/hook`, events: 'subscription.created' })
          .expect(201);
        const { id, secret } = created.body.data as { id: string; secret: string };
        expect(secret).toMatch(/^whsec_/);

        // Listed endpoints carry a preview, never the secret.
        const listed = await http
          .get('/api/v1/webhooks/me')
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
        expect(JSON.stringify(listed.body.data)).not.toContain(secret);
        expect(listed.body.data[0].secretPreview).toBe(`${secret.slice(0, 10)}••••`);

        const subscribe = () =>
          http
            .post(`/api/v1/subscriptions/${product.body.data.id}`)
            .set('Authorization', `Bearer ${token}`)
            .expect(201);
        const waitFor = async (count: number) => {
          for (let attempt = 0; attempt < 120 && received.length < count; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
          expect(received).toHaveLength(count);
        };
        const signedWith = (delivery: (typeof received)[number], key: string) => {
          const header = String(delivery.headers['x-webhook-signature']);
          const timestamp = Number(/t=(\d+)/.exec(header)?.[1]);
          return header === signWebhook(delivery.body, key, timestamp);
        };

        const subscription = await subscribe();
        await waitFor(1);
        expect(JSON.parse(received[0].body)).toMatchObject({
          type: 'subscription.created',
          createdAt: expect.stringMatching(/^\d{4}-.*Z$/),
          data: { productCode: 'HOOKS', planType: 'FIXED' },
        });
        expect(signedWith(received[0], secret)).toBe(true);

        // After a rotation, deliveries are signed with the new secret only.
        const rotated = await http
          .post(`/api/v1/webhooks/${id}/rotate-secret`)
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
        const next = rotated.body.data.secret as string;
        expect(next).not.toBe(secret);
        // Subscribing to a plan that is already active announces nothing.
        await http
          .post(`/api/v1/subscriptions/${subscription.body.data.id}/cancel`)
          .set('Authorization', `Bearer ${token}`)
          .expect(200);
        await subscribe();
        await waitFor(2);
        expect(signedWith(received[1], next)).toBe(true);
        expect(signedWith(received[1], secret)).toBe(false);
        const dead = await prisma.webhookOutbox.create({
          data: {
            endpointId: id,
            eventType: 'subscription.created',
            payload: { example: true },
            attempts: 8,
            failedAt: new Date(),
          },
        });
        const auth = 'Bearer ' + token;
        const failed = await http
          .get('/api/v1/webhooks/' + id + '/failed')
          .set('Authorization', auth)
          .expect(200);
        expect(failed.body.data[0].id).toBe(dead.id);
        const replay = () =>
          http.post('/api/v1/webhooks/' + id + '/replay/' + dead.id).set('Authorization', auth);
        await replay().expect(204);
        await replay().expect(404);
        await waitFor(3);
        expect(JSON.parse(received[2].body).id).toBe(dead.id);
      } finally {
        receiver.closeAllConnections();
        await new Promise((resolve) => receiver.close(resolve));
      }
    });
  });
});
