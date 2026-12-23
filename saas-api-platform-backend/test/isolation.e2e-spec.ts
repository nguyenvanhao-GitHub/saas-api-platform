import { NestExpressApplication } from '@nestjs/platform-express';
import { MemberRole } from '@prisma/client';
import { io, Socket } from 'socket.io-client';
import { hashSync } from 'bcryptjs';
import * as request from 'supertest';
import { createTestApp, resetDatabase } from './helpers';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { RealtimeGateway } from '../src/shared/realtime/realtime.gateway';
import { EmailActions } from '../src/modules/identity/application/email-actions.service';

const password = 'TestUser123';
const passwordHash = hashSync(password, 4);
const roles: MemberRole[] = ['OWNER', 'ADMIN', 'DEVELOPER', 'SUPPORT', 'VIEWER'];
const api = '/api/v1/';
function waitFor(socket: Socket, event: string, ms = 5000) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout waiting for ' + event)), ms);
    socket.once(event, () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
describe('Tenant isolation over HTTP, CSV and Socket.IO', () => {
  let app: NestExpressApplication, db: PrismaService, http: ReturnType<typeof request>;
  const sockets: Socket[] = [];
  beforeAll(async () => {
    ({ app, prisma: db } = await createTestApp());
    await app.listen(0, '127.0.0.1');
    http = request(app.getHttpServer());
  });
  beforeEach(async () => {
    await resetDatabase(db);
  });
  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.close();
  });
  afterAll(async () => {
    await app.close();
  });
  async function login(email: string) {
    const response = await http
      .post(api + 'auth/login')
      .send({ email, password })
      .expect(200);
    return {
      ...response.body.data,
      auth: 'Bearer ' + response.body.data.accessToken,
      cookie: String(response.headers['set-cookie']).split(';')[0],
    };
  }
  async function account(name: string) {
    const email = name + '@example.test';
    return db.user.create({
      data: { email, fullName: name, passwordHash, verifiedAt: new Date() },
    });
  }
  async function tenant(name: string) {
    const user = await account(name);
    const session = await login(user.email);
    const organizationId = session.organization.id;
    const hook = await db.webhookEndpoint.create({
      data: {
        organizationId,
        userId: user.id,
        secretKey: 'test-only',
        targetUrl: 'https://' + name + '.example.test',
      },
    });
    const invoice = await db.invoice.create({
      data: { organizationId, userId: user.id, invoiceNumber: 'INVOICE-' + name, amount: 12 },
    });
    return { session, invoice, hook, organizationId, user };
  }
  async function addRole(organizationId: string, role: MemberRole) {
    const user = await account('member');
    const member = await db.teamMember.create({
      data: { organizationId, userId: user.id, invitedEmail: user.email, status: 'ACTIVE', role },
    });
    return { member, user, session: await login(user.email) };
  }
  async function open(token: string) {
    const socket = io((await app.getUrl()) + '/gateway', {
      autoConnect: false,
      forceNew: true,
      reconnection: false,
      transports: ['websocket'],
      auth: { token },
    });
    sockets.push(socket);
    return socket;
  }
  const send = (org: string, id: string) =>
    app.get(RealtimeGateway).emitGatewayLog(org, {
      id,
      timestamp: new Date().toISOString(),
      level: 'INFO',
      method: 'GET',
      path: '/test',
      status: 200,
      latencyMs: 3,
      ip: '127.0.0.1',
    });
  it.each(roles)('limits %s to its own tenant and granted writes', async (role) => {
    const a = await tenant('alpha'),
      b = await tenant('bravo');
    const session = role === 'OWNER' ? a.session : (await addRole(a.organizationId, role)).session;
    const get = (path: string) => http.get(api + path).set('Authorization', session.auth);
    const rotate = (id: string) =>
      http.post(api + 'webhooks/' + id + '/rotate-secret').set('Authorization', session.auth);
    const canWrite = ['OWNER', 'ADMIN', 'DEVELOPER'].includes(role);
    const canManage = ['OWNER', 'ADMIN'].includes(role);
    expect(session.organization.role).toBe(role);
    const csv = await get('invoices/export/csv').expect(200);
    expect(csv.text).toContain('INVOICE-alpha');
    expect(csv.text).not.toContain('INVOICE-bravo');
    await get('invoices/' + b.invoice.id + '/pdf').expect(404);
    await get('invoices/admin').expect(403);
    const hooks = await get('webhooks/me').expect(200);
    expect(hooks.body.data.map((x: { id: string }) => x.id)).toEqual([a.hook.id]);
    expect(hooks.text).not.toContain('test-only');
    await get('webhooks/' + b.hook.id + '/logs').expect(404);
    await get('webhooks/' + b.hook.id + '/failed').expect(404);
    await rotate(b.hook.id).expect(canWrite ? 404 : 403);
    await rotate(a.hook.id).expect(canWrite ? 200 : 403);
    await http
      .post(api + 'teams/invite')
      .set('Authorization', session.auth)
      .send({ email: 'invited@example.test', role: 'SUPPORT' })
      .expect(canManage ? 201 : 403);
    expect(
      (await db.webhookEndpoint.findUniqueOrThrow({ where: { id: b.hook.id } })).secretKey,
    ).toBe('test-only');
    const s = await open(session.accessToken);
    const ids: string[] = [];
    s.on('gateway:log', (e) => ids.push(e.id));
    const ready = waitFor(s, 'auth:ready');
    s.connect();
    await ready;
    const delivery = waitFor(s, 'gateway:log');
    send(b.organizationId, 'foreign');
    send(a.organizationId, 'own');
    await delivery;
    expect(ids).toEqual(['own']);
  });
  it('disconnects both tabs before sending new data, rejects reconnect, stale access and refresh after a role cycle', async () => {
    const a = await tenant('alpha');
    const { member, session } = await addRole(a.organizationId, 'DEVELOPER');
    const tabs = await Promise.all([open(session.accessToken), open(session.accessToken)]);
    const events: string[] = [];
    await Promise.all(
      tabs.map(async (s) => {
        s.on('gateway:log', (e) => events.push(e.id));
        const ready = waitFor(s, 'auth:ready');
        s.connect();
        await ready;
      }),
    );
    const down = Promise.all(tabs.map((s) => waitFor(s, 'disconnect')));
    const patch = (role: string) =>
      http
        .patch(api + 'teams/members/' + member.id + '/role')
        .set('Authorization', a.session.auth)
        .send({ role })
        .expect(200);
    await patch('VIEWER');
    send(a.organizationId, 'revoked');
    await down;
    expect(events).toEqual([]);
    await patch('DEVELOPER');
    await http
      .get(api + 'auth/me')
      .set('Authorization', session.auth)
      .expect(401);
    await http
      .post(api + 'auth/refresh-token')
      .set('Cookie', session.cookie)
      .expect(401);
    const fresh = await open(session.accessToken);
    const refused = waitFor(fresh, 'disconnect');
    fresh.connect();
    await refused;
    const valid = await login(member.invitedEmail);
    await http
      .delete(api + 'teams/members/' + member.id)
      .set('Authorization', a.session.auth)
      .expect(200);
    await http
      .get(api + 'teams')
      .set('Authorization', valid.auth)
      .expect(401);
    await http
      .post(api + 'auth/refresh-token')
      .set('Cookie', valid.cookie)
      .expect(401);
  });
  it('rejects expired, revoked, superseded and misaddressed invitations, consumes once under concurrency', async () => {
    const a = await tenant('alpha'),
      b = await tenant('bravo');
    const invite = () =>
      http
        .post(api + 'teams/invite')
        .set('Authorization', a.session.auth)
        .send({ email: b.user.email, role: 'VIEWER' })
        .expect(201);
    const current = () => app.get(EmailActions).testMailbox.get('INVITE:' + b.user.email)!;
    const accept = (token: string, auth = b.session.auth) =>
      http
        .post(api + 'auth/accept-invitation')
        .set('Authorization', auth)
        .send({ token });
    const first = await invite();
    const expired = current();
    await db.emailAction.updateMany({
      where: { memberId: first.body.data.id },
      data: { expiresAt: new Date(0) },
    });
    await accept(expired).expect(400);
    await invite();
    const revoked = current();
    await http
      .delete(api + 'teams/members/' + first.body.data.id)
      .set('Authorization', a.session.auth)
      .expect(200);
    await accept(revoked).expect(400);
    await invite();
    const old = current();
    await invite();
    const active = current();
    await accept(old).expect(400);
    await accept(active, a.session.auth).expect(400);
    const results = await Promise.all([accept(active), accept(active)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    await accept(active).expect(400);
    expect(
      await db.teamMember.count({
        where: { organizationId: a.organizationId, userId: b.user.id, status: 'ACTIVE' },
      }),
    ).toBe(1);
  });
});
