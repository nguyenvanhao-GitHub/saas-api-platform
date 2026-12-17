import { createServer, IncomingHttpHeaders } from 'http';
import { AddressInfo } from 'net';
import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { VietQrRules } from '../src/modules/billing/domain/vietqr.rules';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { signWebhook } from '../src/modules/webhooks/infrastructure/webhook-dispatcher';
import { createAdminAndLogin, createTestApp, registerAndLogin, resetDatabase } from './helpers';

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
    it('only settles signed bank callbacks, exactly once', async () => {
      const token = await registerAndLogin(app, 'payer@test.local');
      const product = await prisma.apiProduct.create({
        data: { code: 'FX_PRO', name: 'FX Pro', basePrice: 19.99, planType: 'FIXED' },
      });
      await http
        .post(`/api/v1/subscriptions/${product.id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(201);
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
        content: 'You activated the Pro plan (FIXED).',
      });
      expect((await read('ja')).content).toBe('Proプラン（FIXED）を有効にしました。');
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
          for (let attempt = 0; attempt < 40 && received.length < count; attempt++) {
            await new Promise((resolve) => setTimeout(resolve, 50));
          }
          expect(received).toHaveLength(count);
        };
        const signedWith = (delivery: (typeof received)[number], key: string) => {
          const header = String(delivery.headers['x-webhook-signature']);
          const timestamp = Number(/t=(\d+)/.exec(header)?.[1]);
          return header === signWebhook(delivery.body, key, timestamp);
        };

        await subscribe();
        await waitFor(1);
        expect(JSON.parse(received[0].body)).toMatchObject({
          type: 'subscription.created',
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
        await subscribe();
        await waitFor(2);
        expect(signedWith(received[1], next)).toBe(true);
        expect(signedWith(received[1], secret)).toBe(false);
      } finally {
        receiver.closeAllConnections();
        await new Promise((resolve) => receiver.close(resolve));
      }
    });
  });
});
