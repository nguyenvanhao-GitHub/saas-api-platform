import { NestExpressApplication } from '@nestjs/platform-express';
import { Server } from 'http';
import { AddressInfo, connect } from 'net';
import * as request from 'supertest';
import { EmailActions } from '../src/modules/identity/application/email-actions.service';
import { UsageAlertEvaluator } from '../src/modules/observability/application/usage-alert-evaluator';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { RedisService } from '../src/shared/redis/redis.service';
import { createAdminAndLogin, createTestApp, resetDatabase, subscribedLastMonth } from './helpers';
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

  async function acceptInvite(email: string, viewer: Session) {
    const token = app.get(EmailActions).testMailbox.get('INVITE:' + email);
    const accept = () =>
      http
        .post('/api/v1/auth/accept-invitation')
        .set('Authorization', 'Bearer ' + viewer.token)
        .send({ token });
    const joined = await accept().expect(200);
    expect(joined.body.data).toEqual({
      id: expect.any(String),
      name: expect.any(String),
      slug: expect.any(String),
      role: expect.any(String),
      suspended: false,
    });
    await accept().expect(400);
  }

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

  // For the tests that speak raw TCP. SuperTest opens and closes the server itself, so a
  // port opened here is closed again after the test.
  let opened: Server | undefined;
  const openPort = async () => {
    const server = app.getHttpServer() as Server;
    if (!server.listening) {
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      opened = server;
    }
    return (server.address() as AddressInfo).port;
  };
  afterEach(async () => {
    const server = opened;
    opened = undefined;
    if (server) await new Promise((resolve) => server.close(resolve));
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

    const delivered = { organizationId: owner.orgId, state: 'DELIVERED' };
    for (let n = 0; n < 40 && (await prisma.usageEvent.count({ where: delivered })) < 2; n++)
      await new Promise((resolve) => setTimeout(resolve, 25));
    expect(await prisma.usageEvent.count({ where: delivered })).toBe(2);
    expect(await prisma.usageEvent.count({ where: { ...delivered, cached: true } })).toBe(1);
    await http.get('/gw/' + owner.orgSlug + '/echo/echo?q=1').expect(401);
    expect(await prisma.usageEvent.count({ where: delivered })).toBe(2);

    const daily = await http
      .get('/api/v1/invoices/usage/daily')
      .set('Authorization', 'Bearer ' + owner.token)
      .expect(200);
    expect(daily.body.data).toEqual([
      expect.objectContaining({ delivered: 2, cached: 1, pending: 0 }),
    ]);
    // POST is never cached.
    await http.post(`/gw/${owner.orgSlug}/echo/echo?q=1`).set('X-API-KEY', key.apiKey).expect(200);
    expect(upstream.hits('/lab/echo')).toBe(before + 2);
  });

  it('partitions by locale, active policy and changed upstream and blocks unsupported PII', async () => {
    const owner = await register('scope@acme.test');
    const {
      body: { data: api },
    } = await createApi(owner, {
      slug: 'profile',
      name: 'Profile',
      baseUrl: upstream.baseUrl + '/v1',
      cacheTtlSeconds: 300,
    }).expect(201);
    const a = await createKey(owner);
    const b = await createKey(owner, { keyName: 'second' });
    const get = (key = a.apiKey, lang = 'vi', item = 'normal') =>
      http
        .get('/gw/' + owner.orgSlug + '/profile/profile/' + item)
        .set('X-API-KEY', key)
        .set('Accept-Language', lang);
    expect((await get().expect(200)).body.email).toBe('alpha@example.test');
    expect((await get().expect(200)).headers['x-cache']).toBe('HIT');
    // The upstream never sees the key, so the organization's keys share an entry.
    // Another client application does too. A bad key never reaches the cache.
    expect((await get(b.apiKey).expect(200)).headers['x-cache']).toBe('HIT');
    const phone = await get(b.apiKey).set('User-Agent', 'Phone/1.0').expect(200);
    expect(phone.headers['x-cache']).toBe('HIT');
    await get('sk_live_' + 'x'.repeat(32)).expect(401);
    const other = await get(a.apiKey, 'en').expect(200);
    expect(other.headers['x-cache']).toBe('MISS');
    expect(other.body.locale).toBe('en');
    const auth = 'Bearer ' + owner.token;
    await http
      .post('/api/v1/endpoint-policies')
      .set('Authorization', auth)
      .send({ upstreamApiId: api.id, endpointPath: '/profile/*' })
      .expect(201);
    for (const status of ['MISS', 'HIT']) {
      const result = await get().expect(200);
      expect(result.headers['x-cache']).toBe(status);
      expect(result.body.email).toBe('al***@example.test');
      expect(result.body.rows[0].national_id).toBe('***');
      expect(result.text).not.toContain('alpha@example.test');
      expect(result.headers.etag).not.toBe('"private-version"');
    }
    await http
      .patch('/api/v1/upstream-apis/' + api.id)
      .set('Authorization', auth)
      .send({ baseUrl: upstream.baseUrl + '/v2' })
      .expect(200);
    const changed = await get().expect(200);
    expect(changed.headers['x-cache']).toBe('MISS');
    expect(changed.body.version).toBe('v2');
    for (const item of ['xml', 'broken', 'zip', 'huge', 'stream']) {
      const blocked = await get(a.apiKey, 'vi', item).expect(502);
      expect(blocked.text).not.toContain('alpha@example.test');
    }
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

  it('keeps masking on under a broader rule and answers valid responses it can mask', async () => {
    const owner = await register('narrow@acme.test');
    const auth = `Bearer ${owner.token}`;
    const api = await createApi(owner, {
      slug: 'crm',
      name: 'CRM',
      baseUrl: `${upstream.baseUrl}/crm`,
    }).expect(201);
    const upstreamApiId = api.body.data.id;
    const rule = (body: Record<string, unknown>) =>
      http
        .post('/api/v1/endpoint-policies')
        .set('Authorization', auth)
        .send({ upstreamApiId, ...body })
        .expect(201);
    await rule({ endpointPath: '/customers/*' });
    await rule({ endpointPath: '/**', httpMethod: 'GET', isPiiMaskingEnabled: false });
    const key = await createKey(owner);
    const get = (path: string) =>
      http.get(`/gw/${owner.orgSlug}/crm/${path}`).set('X-API-KEY', key.apiKey);

    expect((await get('customers/1').expect(200)).body.email).toBe('ng***@gmail.com');
    expect((await get('customers/nested').expect(200)).body).toEqual({
      id: 2,
      address: { street: '***', city: '***' },
    });
    const empty = await get('customers/empty').expect(201);
    expect(empty.headers.location).toBe('/customers/9');
    expect((await get('customers/cut').expect(502)).body.code).toBe('UPSTREAM_UNAVAILABLE');

    const audit = await prisma.auditLog.findMany({ where: { resourceType: 'ENDPOINT_POLICY' } });
    expect(audit.map((entry) => entry.description).sort()).toEqual([
      '* /customers/*, PII masking on',
      'GET /**, PII masking off',
    ]);
  });

  it('forwards the whole query string and traces paths longer than the column', async () => {
    const owner = await register('query@acme.test');
    await createApi(owner, { slug: 'lab', name: 'Lab', baseUrl: `${upstream.baseUrl}/lab` }).expect(
      201,
    );
    const key = await createKey(owner);
    const get = (path: string) =>
      http.get(`/gw/${owner.orgSlug}/lab/${path}`).set('X-API-KEY', key.apiKey);

    const echo = await get('echo?next=https://a.test/?page=2&x=1').expect(200);
    expect(echo.body.query).toBe('?next=https://a.test/?page=2&x=1');

    await get('x'.repeat(400)).expect(404);
    const traces = () => prisma.requestTrace.findMany({ where: { httpStatus: 404 } });
    for (let n = 0; n < 40 && !(await traces()).length; n++)
      await new Promise((resolve) => setTimeout(resolve, 25));
    expect((await traces())[0].endpoint).toMatch(/^\/lab\/x{249}…$/);
  });

  it('hands requests on as the client wrote them, up to 10 MB', async () => {
    const owner = await register('faithful@acme.test');
    await createApi(owner, { slug: 'lab', name: 'Lab', baseUrl: `${upstream.baseUrl}/lab` }).expect(
      201,
    );
    const key = await createKey(owner);
    const port = await openPort();
    /** Raw HTTP: SuperTest would tidy up what these requests are about. */
    const raw = (head: string, body: string | Buffer = '') =>
      new Promise<{ status: number; text: string }>((resolve, reject) => {
        const client = connect(port, '127.0.0.1', () => {
          client.write(
            `${head.replace('/lab', `/gw/${owner.orgSlug}/lab`)}\r\nHost: test\r\n` +
              `X-API-KEY: ${key.apiKey}\r\nConnection: close\r\n\r\n`,
          );
          client.write(body);
        });
        let answer = '';
        client.on('data', (chunk) => (answer += chunk));
        client.on('error', reject);
        client.on('close', () => {
          const text = answer.replace('HTTP/1.1 100 Continue\r\n\r\n', '');
          resolve({ status: Number(text.split(' ')[1]), text });
        });
      });

    // What curl does with larger bodies.
    const expecting = await raw(
      'POST /lab/echo HTTP/1.1\r\nExpect: 100-continue\r\nContent-Length: 5',
      'hello',
    );
    expect(expecting).toMatchObject({ status: 200 });
    expect(expecting.text).toContain('"body":"hello"');
    // A search with a body, a slash at the end and an encoded one in the middle.
    const search = await raw('GET /lab/echo/a%2Fb/ HTTP/1.1\r\nContent-Length: 5', 'query');
    expect(search.text).toContain('"path":"/lab/echo/a%2Fb/"');
    expect(search.text).toContain('"body":"query"');

    // A chunked body does not say how long it will be.
    const chunk = Buffer.concat([
      Buffer.from(`${(1024 * 1024).toString(16)}\r\n`),
      Buffer.alloc(1024 * 1024, 'x'),
      Buffer.from('\r\n'),
    ]);
    const tenMegabytesAnd = (rest: string) =>
      raw(
        'POST /lab/echo HTTP/1.1\r\nTransfer-Encoding: chunked',
        Buffer.concat([...Array<Buffer>(10).fill(chunk), Buffer.from(`${rest}0\r\n\r\n`)]),
      );
    expect(await tenMegabytesAnd('')).toMatchObject({ status: 200 });
    // One byte too many, at the very end: the refusal closes the connection, and a client
    // that is still sending by then may see a broken pipe instead of the answer.
    expect(await tenMegabytesAnd('1\r\nx\r\n')).toMatchObject({ status: 413 });
  });

  it('changes a key in use: its limits apply at once and callers keep the secret', async () => {
    const owner = await register('edit-key@acme.test');
    await createApi(owner, { slug: 'fx', name: 'FX', baseUrl: `${upstream.baseUrl}/fx` }).expect(
      201,
    );
    const key = await createKey(owner);
    const call = () => http.get(`/gw/${owner.orgSlug}/fx/rates`).set('X-API-KEY', key.apiKey);
    const edit = (session: Session, body: object) =>
      http
        .patch(`/api/v1/api-keys/${key.id}`)
        .set('Authorization', `Bearer ${session.token}`)
        .send(body);
    await call().expect(200);

    const refused = await edit(owner, { ipWhitelist: '10.0.0.0/8; 10.1.0.0/16' }).expect(400);
    expect(refused.body.errors[0]).toContain('CIDR');
    await edit(owner, { ipWhitelist: '10.0.0.0/8' }).expect(200);
    expect((await call().expect(403)).body.code).toBe('API_KEY_IP_NOT_ALLOWED');
    const opened = await edit(owner, { ipWhitelist: '', rateLimitPerMinute: 7 }).expect(200);
    expect(opened.body.data).toMatchObject({ ipWhitelist: null, rateLimitPerMinute: 7 });
    expect((await call().expect(200)).headers['x-ratelimit-limit']).toBe('7');

    const stranger = await register('stranger@acme.test');
    await edit(stranger, { rateLimitPerMinute: 9 }).expect(404);
  });

  it('keeps a key limited to an API working after that API is renamed', async () => {
    const owner = await register('rename@acme.test');
    const auth = `Bearer ${owner.token}`;
    const api = await createApi(owner, {
      slug: 'fx',
      name: 'FX',
      baseUrl: `${upstream.baseUrl}/fx`,
    }).expect(201);
    await createApi(owner, { slug: 'crm', name: 'CRM', baseUrl: `${upstream.baseUrl}/crm` }).expect(
      201,
    );
    const key = await createKey(owner, { allowedApis: ['fx'] });
    // Same slug in another organization: its keys must not be touched.
    const other = await register('rename-other@acme.test');
    await createKey(other, { allowedApis: ['fx'] });
    const get = (path: string) =>
      http.get(`/gw/${owner.orgSlug}/${path}`).set('X-API-KEY', key.apiKey);
    await get('fx/rates').expect(200);

    await http
      .patch(`/api/v1/upstream-apis/${api.body.data.id}`)
      .set('Authorization', auth)
      .send({ slug: 'forex' })
      .expect(200);
    await get('forex/rates').expect(200);
    await get('fx/rates').expect(404);
    expect((await get('crm/customers/1').expect(403)).body.code).toBe('API_KEY_SCOPE');
    const scopes = await prisma.apiKey.findMany({ orderBy: { createdAt: 'asc' } });
    expect(scopes.map((k) => k.allowedApis)).toEqual([['forex'], ['fx']]);

    await http
      .post('/api/v1/api-keys')
      .set('Authorization', auth)
      .send({ keyName: 'late', expiresAt: '2020-01-01T00:00:00.000Z' })
      .expect(400);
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

  it('keeps the circuit closed when clients break off or stall their uploads', async () => {
    const owner = await register('upload@acme.test');
    await createApi(owner, {
      slug: 'lab',
      name: 'Lab',
      baseUrl: `${upstream.baseUrl}/lab`,
      timeoutMs: 300,
    }).expect(201);
    const key = await createKey(owner, { rateLimitPerMinute: 100 });
    const path = `/gw/${owner.orgSlug}/lab/upload`;
    const port = await openPort();

    // Hanging up earlier would test nothing: the upstream would not be involved yet.
    const allForwarded = async () => {
      while (upstream.hits('/lab/upload') < 6) await new Promise((r) => setTimeout(r, 10));
    };
    /** Announces 1 MB, sends 1 KB, then hangs up or just stops sending. */
    const upload = (hangUp: boolean) =>
      new Promise<string>((resolve, reject) => {
        const client = connect(port, '127.0.0.1', () => {
          client.write(
            `POST ${path} HTTP/1.1\r\nHost: test\r\nX-API-KEY: ${key.apiKey}\r\n` +
              'Content-Length: 1000000\r\nConnection: close\r\n\r\n',
          );
          client.write(Buffer.alloc(1000));
          if (hangUp) void allForwarded().then(() => client.destroy());
        });
        let answer = '';
        client.on('data', (chunk) => (answer += chunk));
        client.on('error', reject);
        client.on('close', () => resolve(answer));
      });

    // The circuit opens after 5 failures; both kinds alone would have opened it.
    await Promise.all(Array.from({ length: 6 }, () => upload(true)));
    const stalled = await Promise.all(Array.from({ length: 6 }, () => upload(false)));
    expect(stalled.every((answer) => answer.startsWith('HTTP/1.1 504'))).toBe(true);
    expect(upstream.hits('/lab/upload')).toBe(12);

    await http.get(path).set('X-API-KEY', key.apiKey).expect(200);
  });

  // An error nobody listens to ends the process, and with it the API for every customer.
  it('survives clients that leave, and upstreams that hang up, before the answer is read', async () => {
    const owner = await register('leaver@acme.test');
    await createApi(owner, {
      slug: 'lab',
      name: 'Lab',
      baseUrl: `${upstream.baseUrl}/lab`,
      timeoutMs: 2000,
    }).expect(201);
    const key = await createKey(owner, { rateLimitPerMinute: 100 });
    const base = `/gw/${owner.orgSlug}/lab`;
    const port = await openPort();
    const crashes: unknown[] = [];
    const onCrash = (error: unknown) => crashes.push(error);
    process.on('uncaughtException', onCrash);
    try {
      await Promise.all(
        ['/slow?ms=200', '/slow?ms=200&status=500', '/cut'].map(
          (path) =>
            new Promise<void>((resolve) => {
              const client = connect(port, '127.0.0.1', () => {
                client.write(
                  `GET ${base}${path} HTTP/1.1\r\nHost: test\r\nX-API-KEY: ${key.apiKey}\r\n\r\n`,
                );
                setTimeout(() => client.destroy(), 100);
              });
              client.on('error', () => undefined);
              client.on('close', () => resolve());
            }),
        ),
      );
      await new Promise((resolve) => setTimeout(resolve, 400));
    } finally {
      process.off('uncaughtException', onCrash);
    }
    expect(crashes).toEqual([]);
    await http.get(`${base}/status/200`).set('X-API-KEY', key.apiKey).expect(200);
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

  it('verifies email and invalidates sessions on one-time password reset', async () => {
    const email = 'recovery@acme.test';
    const user = await register(email);
    const mail = app.get(EmailActions).testMailbox;
    const auth = 'Bearer ' + user.token;
    await http.post('/api/v1/auth/request-verification').set('Authorization', auth).expect(204);
    await http
      .post('/api/v1/auth/verify-email')
      .set('Authorization', auth)
      .send({ token: mail.get('VERIFY:' + email) })
      .expect(204);
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).verifiedAt).toBeTruthy();
    await http.post('/api/v1/auth/forgot-password').send({ email }).expect(204);
    const reset = () =>
      http
        .post('/api/v1/auth/reset-password')
        .send({ token: mail.get('RESET:' + email), password: 'FreshPass123' });
    await reset().expect(204);
    await reset().expect(400);
    await http.get('/api/v1/users/me').set('Authorization', auth).expect(401);
    await http.post('/api/v1/auth/refresh-token').set('Cookie', user.cookie).expect(401);
    const login = await http
      .post('/api/v1/auth/login')
      .send({ email, password: 'FreshPass123' })
      .expect(200);
    const elsewhere = await http
      .post('/api/v1/auth/login')
      .send({ email, password: 'FreshPass123' })
      .expect(200);
    const cookieOf = (res: { headers: Record<string, string> }) =>
      String(res.headers['set-cookie']).split(';')[0];
    const changed = await http
      .post('/api/v1/auth/change-password')
      .set('Authorization', 'Bearer ' + login.body.data.accessToken)
      .set('Cookie', cookieOf(login))
      .send({ currentPassword: 'FreshPass123', newPassword: 'OtherPass123' })
      .expect(200);
    // The one who changed it goes on; everybody else is out.
    const me = (token: string) =>
      http.get('/api/v1/users/me').set('Authorization', 'Bearer ' + token);
    const refresh = (cookie: string) =>
      http.post('/api/v1/auth/refresh-token').set('Cookie', cookie);
    await me(changed.body.data.accessToken).expect(200);
    await refresh(cookieOf(changed)).expect(200);
    await me(login.body.data.accessToken).expect(401);
    await me(elsewhere.body.data.accessToken).expect(401);
    await refresh(cookieOf(login)).expect(401);
    await refresh(cookieOf(elsewhere)).expect(401);
    const trail = await prisma.auditLog.findMany({ where: { action: { startsWith: 'PASSWORD' } } });
    expect(trail.map((entry) => [entry.action, entry.userEmail]).sort()).toEqual([
      ['PASSWORD_CHANGED', email],
      ['PASSWORD_RESET', email],
    ]);
    expect(JSON.stringify(trail)).not.toMatch(/Pass123/);
  });

  // A deploy stops the process while customers are calling. It used to hang or crash
  // there, and calls that had just been served were never recorded as delivered.
  it('answers and records the calls under way before it shuts down', async () => {
    const second = await createTestApp();
    await second.app.listen(0, '127.0.0.1');
    const { port } = second.app.getHttpServer().address() as AddressInfo;
    const owner = await register('deploy@acme.test');
    await createApi(owner, { slug: 'lab', name: 'Lab', baseUrl: `${upstream.baseUrl}/lab` }).expect(
      201,
    );
    const key = await createKey(owner, { rateLimitPerMinute: 100 });
    const before = upstream.hits('/lab/slow');
    const calls = Array.from({ length: 20 }, () =>
      fetch(`http://127.0.0.1:${port}/gw/${owner.orgSlug}/lab/slow?ms=300`, {
        headers: { 'x-api-key': key.apiKey, connection: 'close' },
      }).then((res) => res.status),
    );
    while (upstream.hits('/lab/slow') < before + 20) await new Promise((r) => setTimeout(r, 5));

    const started = Date.now();
    await second.app.close();
    expect(Date.now() - started).toBeLessThan(5000);
    expect(await Promise.all(calls)).toEqual(Array(20).fill(200));
    const where = { organizationId: owner.orgId };
    expect(await prisma.usageEvent.count({ where: { ...where, state: 'DELIVERED' } })).toBe(20);
    expect(await prisma.requestTrace.count({ where })).toBe(20);
  });

  it('applies the permission matrix of the active organization', async () => {
    const owner = await register('boss@acme.test');
    await http
      .post('/api/v1/teams/invite')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'viewer@acme.test', role: 'VIEWER' })
      .expect(201);
    // The invitation is accepted only after proving mailbox access.
    const viewer = await register('viewer@acme.test');
    await acceptInvite('viewer@acme.test', viewer);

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

  it('renames, hands over and leaves an organization', async () => {
    const call = (token: string, method: 'get' | 'post' | 'patch', path: string, body?: object) =>
      http[method](`/api/v1/${path}`).set('Authorization', `Bearer ${token}`).send(body);
    const refresh = async (cookie: string) => {
      const res = await http.post('/api/v1/auth/refresh-token').set('Cookie', cookie).expect(200);
      const { accessToken: token, organization } = res.body.data;
      return { token, organization, cookie: String(res.headers['set-cookie']).split(';')[0] };
    };
    const owner = await register('boss@acme.test');
    await call(owner.token, 'patch', 'organizations/current', { name: ' Acme Corp ' }).expect(200);
    await call(owner.token, 'patch', 'organizations/current', { name: 'x' }).expect(400);
    const renamed = await call(owner.token, 'get', 'organizations').expect(200);
    const alert = { thresholdPercentage: 80, channel: 'IN_APP' };
    await call(owner.token, 'post', 'alerts', alert).expect(201);
    expect(renamed.body.data).toEqual([
      expect.objectContaining({ name: 'Acme Corp', slug: owner.orgSlug, role: 'OWNER' }),
    ]);

    const invite = { email: 'dev@acme.test', role: 'DEVELOPER' };
    await call(owner.token, 'post', 'teams/invite', invite).expect(201);
    const dev = await register('dev@acme.test');
    await acceptInvite('dev@acme.test', dev);
    // An active member keeps the role they have.
    const again = await call(owner.token, 'post', 'teams/invite', { ...invite, role: 'VIEWER' });
    expect(again.status).toBe(409);
    const switched = await call(dev.token, 'post', 'auth/switch-organization', {
      organizationId: owner.orgId,
    })
      .set('Cookie', dev.cookie)
      .expect(200);
    const member = {
      token: switched.body.data.accessToken,
      cookie: String(switched.headers['set-cookie']).split(';')[0],
    };
    await call(member.token, 'post', 'alerts', alert).expect(201);
    await call(member.token, 'patch', 'organizations/current', { name: 'Mine now' }).expect(403);

    const team = await call(owner.token, 'get', 'teams').expect(200);
    const row = team.body.data.members.find(
      (m: { invitedEmail: string }) => m.invitedEmail === invite.email,
    );
    const handOver = (token: string, memberId: string) =>
      call(token, 'post', 'teams/transfer-ownership', { memberId });
    await handOver(member.token, row.id).expect(403);
    await call(owner.token, 'post', 'teams/leave').expect(403);
    await handOver(owner.token, row.id).expect(200);

    // Both go on after a refresh, each with the new role.
    await call(owner.token, 'get', 'teams').expect(401);
    const before = await refresh(owner.cookie);
    const after = await refresh(member.cookie);
    expect(before.organization).toMatchObject({ id: owner.orgId, role: 'ADMIN' });
    expect(after.organization).toMatchObject({ id: owner.orgId, role: 'OWNER' });
    await call(after.token, 'post', 'teams/leave').expect(403);
    await call(before.token, 'post', 'teams/leave').expect(200);
    await call(before.token, 'get', 'teams').expect(401);
    const home = await refresh(before.cookie);
    // The organization they gave away was the only one they had.
    expect(home.organization).toMatchObject({ role: 'OWNER' });
    expect(home.organization.id).not.toBe(owner.orgId);

    const { ownerId } = await prisma.organization.findUniqueOrThrow({
      where: { id: owner.orgId },
    });
    expect(ownerId).toBe(row.user.id);
    const trail = await call(after.token, 'get', 'audit-logs/organization?size=50').expect(200);
    expect(trail.body.data.content.map((e: { action: string }) => e.action)).toEqual(
      expect.arrayContaining(['ORG_RENAMED', 'ORG_OWNER_CHANGED', 'MEMBER_LEFT']),
    );
    const viewerTrail = await call(home.token, 'get', 'audit-logs').expect(403);
    expect(viewerTrail.body.code).toBe('FORBIDDEN');

    // Someone who left watches nothing in the organization any more.
    await call(after.token, 'post', 'teams/invite', invite).expect(409);
    expect(await prisma.usageAlert.findMany({ where: { isDeleted: false } })).toEqual([
      expect.objectContaining({ userId: row.user.id }),
    ]);
  });

  it('suspends an organization at once and lets it go on again', async () => {
    const admin = await createAdminAndLogin(app, prisma);
    const owner = await register('owner@acme.test');
    await createApi(owner, { slug: 'fx', name: 'FX', baseUrl: `${upstream.baseUrl}/fx` }).expect(
      201,
    );
    const key = await createKey(owner);
    const gateway = (apiKey = key.apiKey) =>
      http.get(`/gw/${owner.orgSlug}/fx/rates`).set('X-API-KEY', apiKey);
    await gateway().expect(200);

    const setStatus = (token: string, body: object) =>
      http
        .patch(`/api/v1/admin/organizations/${owner.orgId}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send(body);
    const suspend = { suspended: true, reason: 'Unpaid invoice' };
    await setStatus(owner.token, suspend).expect(403);
    await setStatus(admin, { suspended: true }).expect(400);
    await setStatus(admin, suspend).expect(200);
    const refused = await gateway().expect(403);
    expect(refused.body.code).toBe('ORGANIZATION_SUSPENDED');
    // Strangers learn nothing about it.
    expect((await gateway('sk_live_unknown')).status).toBe(401);
    expect(await prisma.usageEvent.count({ where: { organizationId: owner.orgId } })).toBe(1);

    const list = (query: string) =>
      http.get(`/api/v1/admin/organizations?${query}`).set('Authorization', `Bearer ${admin}`);
    const suspended = await list('suspended=true').expect(200);
    expect(suspended.body.data.content).toEqual([
      expect.objectContaining({
        id: owner.orgId,
        ownerEmail: 'owner@acme.test',
        members: 1,
        suspendedReason: 'Unpaid invoice',
      }),
    ]);
    expect((await list('search=OWNER@acme').expect(200)).body.data.totalElements).toBe(1);
    const mine = await http
      .get('/api/v1/organizations')
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    expect(mine.body.data[0].suspended).toBe(true);

    await setStatus(admin, { suspended: false }).expect(200);
    await setStatus(admin, { suspended: false }).expect(200);
    await gateway().expect(200);
    const told = await prisma.notification.findMany({ orderBy: { createdAt: 'asc' } });
    expect(told.map((n) => n.messageKey)).toEqual(['org_suspended', 'org_resumed']);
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
    // Bought this month: nothing is owed for the month before.
    await http
      .post('/api/v1/invoices/generate')
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);
    await subscribedLastMonth(prisma, owner.orgId);
    const invoice = await http
      .post('/api/v1/invoices/generate')
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(201);
    expect(invoice.body.data).toMatchObject({ organizationId: owner.orgId, amount: 11 });

    const repeat = await http
      .post('/api/v1/invoices/generate')
      .set('Authorization', 'Bearer ' + owner.token)
      .expect(201);
    expect(repeat.body.data.id).toBe(invoice.body.data.id);
    expect(repeat.body.data.amountVnd).toBe(279950);

    // A viewer of the same organization sees the plan and the invoice, but cannot pay or subscribe.
    await http
      .post('/api/v1/teams/invite')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ email: 'billing-viewer@acme.test', role: 'VIEWER' })
      .expect(201);
    const viewer = await register('billing-viewer@acme.test');
    await acceptInvite('billing-viewer@acme.test', viewer);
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
    expect(seen.body.data.content.map((i: { id: string }) => i.id)).toEqual([invoice.body.data.id]);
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
    expect(none.body.data).toMatchObject({ content: [], totalElements: 0 });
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
    const alert = await http
      .post('/api/v1/alerts')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ thresholdPercentage: 80 })
      .expect(201);
    // Trying the alert out must not use up the real one.
    await http
      .post(`/api/v1/alerts/${alert.body.data.id}/test`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    await prisma.usageEvent.createMany({
      data: Array.from({ length: 820 }, (_, index) => ({
        requestId: 'q' + index,
        organizationId: owner.orgId,
        upstreamApiId: owner.orgId,
        httpStatus: 200,
        cached: false,
        state: 'DELIVERED',
        occurredAt: new Date(),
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

  // The test database runs on Vietnamese time (global-setup.ts). Calls used to be stored
  // seven hours in the past there, and showed up under the wrong hour and day.
  it('files a call under the hour it was made, whatever the time zone of the server', async () => {
    const owner = await register('clock@acme.test');
    await createApi(owner, { slug: 'crm', name: 'CRM', baseUrl: `${upstream.baseUrl}/crm` });
    const key = await createKey(owner);
    const hour = () => new Date(new Date().setUTCMinutes(0, 0, 0)).toISOString();
    const before = hour();
    await http.get(`/gw/${owner.orgSlug}/crm/customers/1`).set('X-API-KEY', key.apiKey).expect(200);
    const hours = [before, hour()];

    const [event] = await prisma.$queryRaw<{ age: number }[]>`
      SELECT extract(epoch FROM now() - "occurredAt")::float AS age
      FROM usage_events WHERE "organizationId" = ${owner.orgId}::uuid`;
    expect(Math.abs(event.age)).toBeLessThan(60);

    let busy: { bucket: string; totalRequests: number }[] = [];
    for (let attempt = 0; attempt < 20 && !busy.length; attempt++) {
      const overview = await http
        .get('/api/v1/analytics/overview')
        .set('Authorization', `Bearer ${owner.token}`)
        .expect(200);
      busy = overview.body.data.timeSeries.filter((row: (typeof busy)[0]) => row.totalRequests);
      if (!busy.length) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(busy).toHaveLength(1);
    expect(hours).toContain(busy[0].bucket);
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

    const statuses = async (query: string, expected = 200) => {
      const res = await http
        .get(`/api/v1/traces?${query}`)
        .set('Authorization', `Bearer ${owner.token}`)
        .expect(expected);
      return res.body.data?.map((t: { httpStatus: number }) => t.httpStatus);
    };
    expect(await statuses('outcome=ERROR')).toEqual([401, 429]);
    expect(await statuses('outcome=SUCCESS&search=RATES')).toEqual([200, 200]);
    expect(await statuses(`search=${limited.traceId}`)).toEqual([429]);
    expect(await statuses(`before=${limited.timestamp}`)).toEqual([200, 200]);
    await statuses('before=yesterday', 400);

    const stranger = await register('stranger@other.test');
    const other = await http
      .get('/api/v1/usage/summary')
      .set('Authorization', `Bearer ${stranger.token}`)
      .expect(200);
    expect(other.body.data.totalRequests).toBe(0);
  });
});
