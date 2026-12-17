import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { UsageAlertEvaluator } from '../src/modules/observability/application/usage-alert-evaluator';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { RedisService } from '../src/shared/redis/redis.service';
import { createAdminAndLogin, createTestApp, resetDatabase } from './helpers';
import { startUpstreamStub, UpstreamStub } from './upstream-stub';

interface Session {
  token: string;
  orgSlug: string;
  orgId: string;
  cookie: string;
}

describe('Gateway data plane & multi-tenancy (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  let upstream: UpstreamStub;

  const register = async (email: string): Promise<Session> => {
    const res = await http
      .post('/api/v1/auth/register')
      .send({ email, password: 'Secret123', fullName: email.split('@')[0] })
      .expect(201);
    return {
      token: res.body.data.accessToken,
      orgSlug: res.body.data.organization.slug,
      orgId: res.body.data.organization.id,
      cookie: String(res.headers['set-cookie']).split(';')[0],
    };
  };

  const createApi = (s: Session, body: Record<string, unknown>) =>
    http.post('/api/v1/upstream-apis').set('Authorization', `Bearer ${s.token}`).send(body);

  const createKey = async (s: Session, body: Record<string, unknown> = {}) => {
    const res = await http
      .post('/api/v1/api-keys')
      .set('Authorization', `Bearer ${s.token}`)
      .send({ keyName: 'test', ...body })
      .expect(201);
    return res.body.data as { id: string; apiKey: string };
  };

  beforeAll(async () => {
    upstream = await startUpstreamStub();
    ({ app, prisma } = await createTestApp());
    http = request(app.getHttpServer());
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
    await upstream.close();
  });

  it('proxies a real request, enforces the token bucket and never stores the key', async () => {
    const owner = await register('owner@acme.test');
    await createApi(owner, { slug: 'fx', name: 'FX', baseUrl: `${upstream.baseUrl}/fx` }).expect(
      201,
    );
    const key = await createKey(owner, { rateLimitPerMinute: 3 });
    expect(key.apiKey).toMatch(/^sk_live_/);

    const stored = await prisma.apiKey.findUniqueOrThrow({ where: { id: key.id } });
    expect(JSON.stringify(stored)).not.toContain(key.apiKey);

    const list = await http
      .get('/api/v1/api-keys')
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    expect(list.body.data[0].apiKey).toBeUndefined();
    expect(list.body.data[0].keyHash).toBeUndefined();

    const first = await http
      .get(`/gw/${owner.orgSlug}/fx/rates`)
      .set('X-API-KEY', key.apiKey)
      .expect(200);
    expect(first.body.rates.USD).toBe(25450);
    expect(first.headers['x-ratelimit-limit']).toBe('3');
    expect(first.headers['x-ratelimit-remaining']).toBe('2');
    // The upstream sees who the client is, but never the customer's gateway key.
    expect(upstream.lastHeaders()?.['x-forwarded-for']).toBeDefined();
    expect(upstream.lastHeaders()?.['x-api-key']).toBeUndefined();

    await http.get(`/gw/${owner.orgSlug}/fx/rates`).set('X-API-KEY', key.apiKey).expect(200);
    await http.get(`/gw/${owner.orgSlug}/fx/rates`).set('X-API-KEY', key.apiKey).expect(200);
    const limited = await http
      .get(`/gw/${owner.orgSlug}/fx/rates`)
      .set('X-API-KEY', key.apiKey)
      .expect(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
  });

  it("rejects missing, unknown, revoked and other tenants' keys", async () => {
    const a = await register('alice@tenant.test');
    const b = await register('bob@tenant.test');
    const api = await createApi(a, {
      slug: 'fx',
      name: 'FX',
      baseUrl: `${upstream.baseUrl}/fx`,
    }).expect(201);
    const keyA = await createKey(a);
    const keyB = await createKey(b);
    const url = `/gw/${a.orgSlug}/fx/rates`;

    expect((await http.get(url).expect(401)).body.code).toBe('API_KEY_MISSING');
    await http
      .get(url)
      .set('X-API-KEY', 'sk_live_' + 'x'.repeat(32))
      .expect(401);
    expect((await http.get(url).set('X-API-KEY', keyB.apiKey).expect(401)).body.code).toBe(
      'API_KEY_INVALID',
    );

    // Tenant B cannot see or touch tenant A's configuration.
    const listB = await http
      .get('/api/v1/upstream-apis')
      .set('Authorization', `Bearer ${b.token}`)
      .expect(200);
    expect(listB.body.data).toHaveLength(0);
    await http
      .patch(`/api/v1/upstream-apis/${api.body.data.id}`)
      .set('Authorization', `Bearer ${b.token}`)
      .send({ timeoutMs: 100 })
      .expect(404);

    // Revocation takes effect immediately, despite the 30 s config cache.
    await http.get(url).set('X-API-KEY', keyA.apiKey).expect(200);
    await http
      .delete(`/api/v1/api-keys/${keyA.id}`)
      .set('Authorization', `Bearer ${a.token}`)
      .expect(200);
    await http.get(url).set('X-API-KEY', keyA.apiKey).expect(401);
  });

  it('serves repeated GETs from the cache without calling the upstream', async () => {
    const owner = await register('cache@acme.test');
    await createApi(owner, {
      slug: 'echo',
      name: 'Echo',
      baseUrl: `${upstream.baseUrl}/lab`,
      cacheTtlSeconds: 30,
    }).expect(201);
    const key = await createKey(owner);
    const before = upstream.hits('/lab/echo');

    const miss = await http
      .get(`/gw/${owner.orgSlug}/echo/echo?q=1`)
      .set('X-API-KEY', key.apiKey)
      .expect(200);
    expect(miss.headers['x-cache']).toBe('MISS');

    const hit = await http
      .get(`/gw/${owner.orgSlug}/echo/echo?q=1`)
      .set('X-API-KEY', key.apiKey)
      .expect(200);
    expect(hit.headers['x-cache']).toBe('HIT');
    expect(hit.body).toEqual(miss.body);
    expect(upstream.hits('/lab/echo')).toBe(before + 1);

    // POST is never cached.
    await http.post(`/gw/${owner.orgSlug}/echo/echo?q=1`).set('X-API-KEY', key.apiKey).expect(200);
    expect(upstream.hits('/lab/echo')).toBe(before + 2);
  });

  it('masks personal data on routes covered by a policy', async () => {
    const owner = await register('pii@acme.test');
    const api = await createApi(owner, {
      slug: 'crm',
      name: 'CRM',
      baseUrl: `${upstream.baseUrl}/crm`,
    }).expect(201);
    await http
      .post('/api/v1/endpoint-policies')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ upstreamApiId: api.body.data.id, endpointPath: '/customers/*' })
      .expect(201);
    const key = await createKey(owner);

    const res = await http
      .get(`/gw/${owner.orgSlug}/crm/customers/1`)
      .set('X-API-KEY', key.apiKey)
      .expect(200);
    expect(res.body.email).toBe('ng***@gmail.com');
    expect(res.body.phone).not.toBe('0912345678');
  });

  it('turns slow upstreams into 504 and opens the circuit after repeated 5xx', async () => {
    const owner = await register('lab@acme.test');
    await createApi(owner, {
      slug: 'lab',
      name: 'Lab',
      baseUrl: `${upstream.baseUrl}/lab`,
      timeoutMs: 300,
    }).expect(201);
    const key = await createKey(owner, { rateLimitPerMinute: 100 });
    const base = `/gw/${owner.orgSlug}/lab`;

    const timeout = await http.get(`${base}/slow?ms=1000`).set('X-API-KEY', key.apiKey).expect(504);
    expect(timeout.body.code).toBe('UPSTREAM_TIMEOUT');

    for (let i = 0; i < 4; i++) {
      await http.get(`${base}/status/500`).set('X-API-KEY', key.apiKey).expect(500);
    }
    // 1 timeout + 4 server errors = 5 consecutive failures: the circuit is open.
    const open = await http.get(`${base}/status/200`).set('X-API-KEY', key.apiKey).expect(503);
    expect(open.body.code).toBe('UPSTREAM_CIRCUIT_OPEN');
    expect(open.headers['retry-after']).toBeDefined();
  });

  it('blocks traversal, internal upstream addresses and firewalled IPs', async () => {
    const owner = await register('sec@acme.test');
    await createApi(owner, { slug: 'fx', name: 'FX', baseUrl: `${upstream.baseUrl}/fx` }).expect(
      201,
    );
    const key = await createKey(owner);

    const traversal = await http
      .get(`/gw/${owner.orgSlug}/fx/..%2f..%2fadmin`)
      .set('X-API-KEY', key.apiKey)
      .expect(400);
    expect(traversal.body.code).toBe('INVALID_PATH');

    const ssrf = await createApi(owner, {
      slug: 'meta',
      name: 'Meta',
      baseUrl: 'http://169.254.169.254/latest',
    }).expect(400);
    expect(ssrf.body.detail).toContain('nội bộ');

    const rule = await http
      .post('/api/v1/firewall')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ ruleType: 'DENY', cidrIp: '127.0.0.1/32' })
      .expect(201);
    const blocked = await http
      .get(`/gw/${owner.orgSlug}/fx/rates`)
      .set('X-API-KEY', key.apiKey)
      .expect(403);
    expect(blocked.body.code).toBe('IP_BLOCKED');

    // The hit counter is bumped after the response, so poll briefly.
    let hits = 0;
    for (let attempt = 0; attempt < 20 && hits === 0; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      const rules = await http
        .get('/api/v1/firewall')
        .set('Authorization', `Bearer ${owner.token}`)
        .expect(200);
      hits = rules.body.data[0].blockedHits;
    }
    expect(hits).toBe(1);

    await http
      .delete(`/api/v1/firewall/${rule.body.data.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    await http.get(`/gw/${owner.orgSlug}/fx/rates`).set('X-API-KEY', key.apiKey).expect(200);
  });

  it('applies the permission matrix of the active organization', async () => {
    const owner = await register('boss@acme.test');
    await http
      .post('/api/v1/teams/invite')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'viewer@acme.test', role: 'VIEWER' })
      .expect(201);
    // The invite is accepted automatically when the person signs up.
    const viewer = await register('viewer@acme.test');

    const orgs = await http
      .get('/api/v1/organizations')
      .set('Authorization', `Bearer ${viewer.token}`)
      .expect(200);
    expect(orgs.body.data.map((o: { slug: string }) => o.slug)).toContain(owner.orgSlug);

    const switched = await http
      .post('/api/v1/auth/switch-organization')
      .set('Authorization', `Bearer ${viewer.token}`)
      .set('Cookie', viewer.cookie)
      .send({ organizationId: owner.orgId })
      .expect(200);
    const viewerInAcme = switched.body.data.accessToken;
    expect(switched.body.data.permissions).toContain('apikey:read');
    expect(switched.body.data.permissions).not.toContain('apikey:write');

    await http.get('/api/v1/api-keys').set('Authorization', `Bearer ${viewerInAcme}`).expect(200);
    await http
      .post('/api/v1/api-keys')
      .set('Authorization', `Bearer ${viewerInAcme}`)
      .send({ keyName: 'x' })
      .expect(403);
    await http
      .post('/api/v1/teams/invite')
      .set('Authorization', `Bearer ${viewerInAcme}`)
      .send({ email: 'x@acme.test' })
      .expect(403);

    const audit = await prisma.auditLog.findMany({ where: { organizationId: owner.orgId } });
    expect(audit.map((a) => a.action)).toContain('MEMBER_INVITED');
  });

  it('bills the organization: members see its invoices, only owners and admins pay', async () => {
    const admin = await createAdminAndLogin(app, prisma);
    const product = await http
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({ name: 'Pro', basePrice: 10, planType: 'FIXED', rateLimitPerMinute: 60 })
      .expect(201);

    const owner = await register('billing-owner@acme.test');
    await http
      .post(`/api/v1/subscriptions/${product.body.data.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(201);
    const invoice = await http
      .post('/api/v1/invoices/generate')
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(201);
    expect(invoice.body.data).toMatchObject({ organizationId: owner.orgId, amount: 11 });

    // A viewer of the same organization sees the plan and the invoice, but cannot pay or subscribe.
    await http
      .post('/api/v1/teams/invite')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'billing-viewer@acme.test', role: 'VIEWER' })
      .expect(201);
    const viewer = await register('billing-viewer@acme.test');
    const switched = await http
      .post('/api/v1/auth/switch-organization')
      .set('Authorization', `Bearer ${viewer.token}`)
      .set('Cookie', viewer.cookie)
      .send({ organizationId: owner.orgId })
      .expect(200);
    const viewerInAcme = switched.body.data.accessToken;
    const seen = await http
      .get('/api/v1/invoices/me')
      .set('Authorization', `Bearer ${viewerInAcme}`)
      .expect(200);
    expect(seen.body.data.map((i: { id: string }) => i.id)).toEqual([invoice.body.data.id]);
    const plans = await http
      .get('/api/v1/subscriptions/me')
      .set('Authorization', `Bearer ${viewerInAcme}`)
      .expect(200);
    expect(plans.body.data).toHaveLength(1);
    await http
      .post('/api/v1/invoices/generate')
      .set('Authorization', `Bearer ${viewerInAcme}`)
      .expect(403);
    await http
      .post(`/api/v1/subscriptions/${product.body.data.id}`)
      .set('Authorization', `Bearer ${viewerInAcme}`)
      .expect(403);

    // Another organization sees nothing of it.
    const stranger = await register('billing-stranger@other.test');
    const none = await http
      .get('/api/v1/invoices/me')
      .set('Authorization', `Bearer ${stranger.token}`)
      .expect(200);
    expect(none.body.data).toEqual([]);
    await http
      .get(`/api/v1/invoices/${invoice.body.data.id}/pdf`)
      .set('Authorization', `Bearer ${stranger.token}`)
      .expect(404);
    await http
      .get(`/api/v1/payments/vietqr/${invoice.body.data.id}`)
      .set('Authorization', `Bearer ${stranger.token}`)
      .expect(404);
  });

  it('warns once when the organization has used 80% of its monthly allowance', async () => {
    const admin = await createAdminAndLogin(app, prisma);
    const product = await http
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${admin}`)
      .send({ name: 'Metered', basePrice: 0, planType: 'METERED', rateLimitPerMinute: 600 })
      .expect(201);
    const owner = await register('quota@acme.test');
    await http
      .post(`/api/v1/subscriptions/${product.body.data.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(201);
    await http
      .post('/api/v1/alerts')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ thresholdPercentage: 80 })
      .expect(201);
    await prisma.requestTrace.createMany({
      data: Array.from({ length: 820 }, (_, i) => ({
        organizationId: owner.orgId,
        traceId: `req_quota_${i}`,
        spanId: `span_${i}`,
        serviceName: 'gateway',
        endpoint: '/fx/rates',
        httpMethod: 'GET',
        httpStatus: 200,
        durationMs: BigInt(5),
      })),
    });

    const evaluator = app.get(UsageAlertEvaluator);
    const redis = app.get(RedisService);
    await redis.del('lock:usage-alerts');
    await expect(evaluator.run()).resolves.toBe(1);
    await redis.del('lock:usage-alerts');
    await expect(evaluator.run()).resolves.toBe(0);

    const notices = await http
      .get('/api/v1/notifications/me')
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    const titles = (notices.body.data.content as Array<{ title: string }>).map((n) => n.title);
    expect(titles.filter((t) => t.includes('82%'))).toHaveLength(1);
  });

  it('rotates refresh cookies and revokes the family when one is replayed', async () => {
    const user = await register('rotate@acme.test');

    const first = await http
      .post('/api/v1/auth/refresh-token')
      .set('Cookie', user.cookie)
      .expect(200);
    const nextCookie = String(first.headers['set-cookie']).split(';')[0];
    expect(first.headers['set-cookie'][0]).toMatch(/HttpOnly/i);
    expect(nextCookie).not.toBe(user.cookie);

    // Replaying the consumed cookie after the grace period for concurrent tabs
    // looks like theft: everything is revoked.
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    await http.post('/api/v1/auth/refresh-token').set('Cookie', user.cookie).expect(401);
    await http.post('/api/v1/auth/refresh-token').set('Cookie', nextCookie).expect(401);
  });

  it('records traces and reports usage for the organization only', async () => {
    const owner = await register('usage@acme.test');
    await createApi(owner, { slug: 'fx', name: 'FX', baseUrl: `${upstream.baseUrl}/fx` }).expect(
      201,
    );
    const key = await createKey(owner, { rateLimitPerMinute: 2 });
    for (let i = 0; i < 3; i++) {
      await http.get(`/gw/${owner.orgSlug}/fx/rates`).set('X-API-KEY', key.apiKey);
    }

    // Traces are written after the response, off the request path.
    let summary;
    for (let attempt = 0; attempt < 20; attempt++) {
      summary = (
        await http.get('/api/v1/usage/summary').set('Authorization', `Bearer ${owner.token}`)
      ).body.data;
      if (summary.totalRequests >= 3) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(summary).toMatchObject({
      totalRequests: 3,
      rateLimited: 1,
      activeApiKeys: 1,
      upstreamApis: 1,
    });
    expect(summary.perApi[0]).toMatchObject({ slug: 'fx', calls: 3 });

    // The waterfall runs in pipeline order; a 429 is marked on the limits stage.
    const traces = await http.get('/api/v1/traces').set('Authorization', `Bearer ${owner.token}`);
    const limited = traces.body.data.find((t: { httpStatus: number }) => t.httpStatus === 429);
    const waterfall = await http
      .get(`/api/v1/traces/${limited.traceId}/waterfall`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    const spans = waterfall.body.data.spans as Array<{ name: string; status: string }>;
    expect(spans.map((s) => s.name)).toEqual([
      'Định tuyến, tường lửa IP, API key',
      'Rate limit, cache, circuit breaker',
      'Upstream',
    ]);
    expect(spans.map((s) => s.status)).toEqual(['OK', 'ERROR', 'OK']);

    // A request without a key is rejected in the first stage, which gets all of its time.
    await http.get(`/gw/${owner.orgSlug}/fx/rates`).expect(401);
    let missingKey;
    for (let attempt = 0; attempt < 20 && !missingKey; attempt++) {
      const latest = await http.get('/api/v1/traces').set('Authorization', `Bearer ${owner.token}`);
      missingKey = latest.body.data.find((t: { httpStatus: number }) => t.httpStatus === 401);
      if (!missingKey) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const rejected = await http
      .get(`/api/v1/traces/${missingKey.traceId}/waterfall`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    const rejectedSpans = rejected.body.data.spans as Array<{ durationMs: number; status: string }>;
    expect(rejectedSpans.map((s) => s.status)).toEqual(['ERROR', 'OK', 'OK']);
    expect(rejectedSpans[1].durationMs + rejectedSpans[2].durationMs).toBe(0);

    const stranger = await register('stranger@other.test');
    const other = await http
      .get('/api/v1/usage/summary')
      .set('Authorization', `Bearer ${stranger.token}`)
      .expect(200);
    expect(other.body.data.totalRequests).toBe(0);
  });
});
