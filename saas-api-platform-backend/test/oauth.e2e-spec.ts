import { NestExpressApplication } from '@nestjs/platform-express';
import { createHash } from 'crypto';
import * as request from 'supertest';
import { PrismaService } from '../src/shared/prisma/prisma.service';
import { createAdminAndLogin, createTestApp, registerAndLogin, resetDatabase } from './helpers';

const CONSOLE = 'http://localhost:4200/login';
type Emails = { email: string; primary: boolean; verified: boolean }[];

describe('Sign-in with GitHub and Google (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  /** Requests sent to the providers: address and form fields. */
  let sent: { url: string; form: URLSearchParams | null }[];
  let github: { id: number; login: string; name: string | null; emails: Emails };
  let google: { sub: string; email: string; email_verified: boolean; name: string };

  const verified = (email: string): Emails => [
    { email: 'old@else.test', primary: false, verified: true },
    { email, primary: true, verified: true },
  ];

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    http = request(app.getHttpServer());
  });

  beforeEach(async () => {
    await resetDatabase(prisma);
    sent = [];
    github = { id: 42, login: 'octo', name: 'Octo Cat', emails: verified('Octo@Test.local') };
    google = { sub: 'g-1', email: 'gina@test.local', email_verified: true, name: 'Gina' };
    jest.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      const form = init?.body instanceof URLSearchParams ? init.body : null;
      sent.push({ url, form });
      const token = form?.get('code') === 'good' ? { access_token: 't' } : { error: 'bad_code' };
      const answers: Record<string, unknown> = {
        'https://github.com/login/oauth/access_token': token,
        'https://api.github.com/user': github,
        'https://api.github.com/user/emails': github.emails,
        'https://oauth2.googleapis.com/token': token,
        'https://openidconnect.googleapis.com/v1/userinfo': google,
      };
      if (!(url in answers)) throw new Error(`Unexpected request to ${url}`);
      return Promise.resolve(Response.json(answers[url]));
    });
  });

  afterEach(() => jest.restoreAllMocks());
  afterAll(() => app.close());

  async function begin(provider = 'github') {
    const res = await http.get(`/api/v1/auth/oauth/${provider}`).expect(302);
    const cookie = String(res.headers['set-cookie']);
    return { url: new URL(res.headers.location), cookie, sent: cookie.split(';')[0] };
  }

  /** Goes to the provider and comes back. Returns where the browser lands and its cookies. */
  async function signIn(provider = 'github', answer: Record<string, string> = { code: 'good' }) {
    const start = await begin(provider);
    const res = await http
      .get(`/api/v1/auth/oauth/${provider}/callback`)
      .query({ state: start.url.searchParams.get('state'), ...answer })
      .set('Cookie', start.sent)
      .expect(302);
    const cookies = (res.headers['set-cookie'] ?? []) as unknown as string[];
    return {
      location: res.headers.location,
      refresh: cookies.find((cookie) => cookie.startsWith('refresh_token=')),
    };
  }

  const session = async (cookie: string) =>
    (await http.post('/api/v1/auth/refresh-token').set('Cookie', cookie.split(';')[0]).expect(200))
      .body.data;

  it('lists the providers that are set up and knows no others', async () => {
    const res = await http.get('/api/v1/auth/oauth').expect(200);
    expect(res.body.data).toEqual({ providers: ['github', 'google'] });
    await http.get('/api/v1/auth/oauth/evil').expect(400);
  });

  it('sends the browser away with a state and a PKCE challenge that only its cookie answers', async () => {
    const { url, cookie } = await begin();
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'http://localhost:3000/api/v1/auth/oauth/github/callback',
    );
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    const [, state, verifier] = cookie.split(';')[0].split('=')[1].split('.');
    expect(url.searchParams.get('state')).toBe(state);
    expect(url.searchParams.get('code_challenge')).toBe(
      createHash('sha256').update(verifier).digest('base64url'),
    );
  });

  it('creates a verified account with its own organization, and finds it again next time', async () => {
    const first = await signIn();
    expect(first.location).toBe(CONSOLE);
    expect(first.refresh).toContain('HttpOnly');
    expect(first.refresh).toContain('SameSite=Strict');
    expect(sent[0].form?.get('code_verifier')).toMatch(/^[\w-]{43}$/);
    const view = await session(first.refresh!);
    expect(view).toMatchObject({
      email: 'octo@test.local',
      fullName: 'Octo Cat',
      role: 'USER',
      organization: { role: 'OWNER' },
    });

    // The same person, after changing the address and the name at GitHub.
    github = { ...github, name: 'New Name', emails: verified('moved@test.local') };
    const again = await session((await signIn()).refresh!);
    expect(again.userId).toBe(view.userId);
    const users = await prisma.user.findMany({ include: { oauthAccounts: true } });
    expect(users).toHaveLength(1);
    expect(users[0].verifiedAt).not.toBeNull();
    expect(users[0].oauthAccounts).toMatchObject([{ provider: 'github', providerId: '42' }]);
  });

  it('joins an account whose address is verified here and at the provider', async () => {
    await registerAndLogin(app, 'gina@test.local');
    const { id } = await prisma.user.update({
      where: { email: 'gina@test.local' },
      data: { verifiedAt: new Date() },
    });
    const view = await session((await signIn('google')).refresh!);
    expect(view.userId).toBe(id);
    expect(await prisma.auditLog.count({ where: { action: 'OAUTH_LINKED' } })).toBe(1);
    // The password still works.
    await http
      .post('/api/v1/auth/login')
      .send({ email: 'gina@test.local', password: 'Secret123' })
      .expect(200);
  });

  it('does not join an account somebody opened with an address they never verified', async () => {
    await registerAndLogin(app, 'octo@test.local');
    expect(await signIn()).toEqual({ location: `${CONSOLE}?oauth=unverified`, refresh: undefined });
    expect(await prisma.oAuthAccount.count()).toBe(0);
  });

  it('keeps platform administrators and locked accounts out', async () => {
    await createAdminAndLogin(app, prisma, 'octo@test.local');
    await prisma.user.updateMany({ data: { verifiedAt: new Date() } });
    expect((await signIn()).location).toBe(`${CONSOLE}?oauth=admin`);

    await signIn('google');
    await prisma.user.update({ where: { email: 'gina@test.local' }, data: { status: 'LOCKED' } });
    expect(await signIn('google')).toEqual({
      location: `${CONSOLE}?oauth=locked`,
      refresh: undefined,
    });
  });

  it('needs an address the provider has verified', async () => {
    github.emails = [{ email: 'octo@test.local', primary: true, verified: false }];
    google.email_verified = false;
    expect((await signIn()).location).toBe(`${CONSOLE}?oauth=email`);
    expect((await signIn('google')).location).toBe(`${CONSOLE}?oauth=email`);
    expect(await prisma.user.count()).toBe(0);
  });

  it('says when the visitor changed their mind or the code is wrong', async () => {
    expect((await signIn('github', { error: 'access_denied' })).location).toBe(
      `${CONSOLE}?oauth=cancelled`,
    );
    expect((await signIn('github', { code: 'used' })).location).toBe(`${CONSOLE}?oauth=failed`);
  });

  it('refuses an answer this browser did not ask for, without calling the provider', async () => {
    const start = await begin();
    const state = start.url.searchParams.get('state')!;
    const callback = (provider: string, query: object, cookie = '') =>
      http.get(`/api/v1/auth/oauth/${provider}/callback`).query(query).set('Cookie', cookie);
    for (const attempt of [
      callback('github', { code: 'good', state }),
      callback('github', { code: 'good', state: 'forged' }, start.sent),
      callback('github', { code: 'good' }, start.sent),
      callback('google', { code: 'good', state }, start.sent),
    ])
      expect((await attempt.expect(302)).headers.location).toBe(`${CONSOLE}?oauth=failed`);
    expect(sent).toEqual([]);
  });
});
