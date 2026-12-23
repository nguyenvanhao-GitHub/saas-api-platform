import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { RequestContext } from '../../../shared/http/request-context';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { RefreshTokenError, RefreshTokenStore } from '../infrastructure/refresh-token.store';
import { AuthService, makeOrgSlug } from './auth.service';
import { LoginAttempts } from './login-attempts.service';

const PASSWORD = 'Correct@Horse1';
// A low cost keeps the suite fast; the service compares against whatever cost the hash carries.
const passwordHash = bcrypt.hashSync(PASSWORD, 4);

const acme = { id: 'org-acme', name: 'Acme', slug: 'acme', isDeleted: false };
const personal = { id: 'org-own', name: "Dev's workspace", slug: 'dev-ab12cd', isDeleted: false };

function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'u-1',
    email: 'dev@test.local',
    fullName: 'Dev',
    role: 'USER',
    status: 'ACTIVE',
    locale: 'vi',
    isDeleted: false,
    passwordHash,
    ...overrides,
  };
}

function setup(
  options: {
    user?: ReturnType<typeof makeUser> | null;
    memberships?: Array<{ role: string; organization: typeof acme }>;
    membershipInOrg?: { role: string; organization: typeof acme } | null;
    rotateError?: RefreshTokenError;
  } = {},
) {
  const user = options.user === undefined ? makeUser() : options.user;
  const tx = {
    user: {
      update: jest.fn(({ data }) => Promise.resolve({ ...user, ...data, sessionVersion: 4 })),
      create: jest.fn(({ data }) => Promise.resolve(makeUser({ ...data, id: 'u-new' }))),
    },
    organization: {
      create: jest.fn(({ data }) =>
        Promise.resolve({ id: 'org-new', name: data.name, slug: data.slug }),
      ),
    },
    teamMember: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
  };
  const prisma = {
    ...tx,
    user: {
      ...tx.user,
      findUnique: jest.fn(({ where }: { where: { email?: string; id?: string } }) =>
        Promise.resolve(user && (where.email === user.email || where.id === user.id) ? user : null),
      ),
    },
    teamMember: {
      ...tx.teamMember,
      findMany: jest.fn().mockResolvedValue(options.memberships ?? []),
      findFirst: jest
        .fn()
        .mockResolvedValue(options.membershipInOrg === undefined ? null : options.membershipInOrg),
    },
    $transaction: jest.fn((work: (client: typeof tx) => Promise<unknown>) => work(tx)),
  };
  const redis = { blacklistToken: jest.fn() };
  const refreshTokens = {
    issue: jest.fn().mockResolvedValue('refresh-1'),
    rotate: jest.fn(() =>
      options.rotateError
        ? Promise.reject(options.rotateError)
        : Promise.resolve({
            session: { userId: 'u-1', orgId: 'org-acme', familyId: 'fam-1' },
            token: 'refresh-2',
          }),
    ),
    revoke: jest.fn(),
    maxAgeMs: 1000,
  };
  const audit = { record: jest.fn() };
  const jwt = new JwtService({ secret: 'test-secret-test-secret-test-secret-123' });
  const config = { get: (_key: string, fallback: unknown) => fallback };
  const attempts = { assertAllowed: jest.fn(), failed: jest.fn(), clear: jest.fn() };
  const service = new AuthService(
    prisma as unknown as PrismaService,
    jwt,
    redis as unknown as RedisService,
    refreshTokens as unknown as RefreshTokenStore,
    audit as unknown as AuditService,
    config as unknown as ConfigService,
    attempts as unknown as LoginAttempts,
  );
  return { service, prisma, tx, redis, refreshTokens, audit, jwt, attempts };
}

describe('AuthService', () => {
  describe('login', () => {
    it('starts in the organization the user owns and puts the org in the token', async () => {
      const { service, jwt, refreshTokens } = setup({
        memberships: [
          { role: 'DEVELOPER', organization: acme },
          { role: 'OWNER', organization: personal },
        ],
      });
      const { view, refreshToken } = await service.login({
        email: 'dev@test.local',
        password: PASSWORD,
      });

      expect(view.organization).toMatchObject({ id: 'org-own', role: 'OWNER' });
      expect(view.permissions).toContain('apikey:write');
      expect(jwt.verify(view.accessToken)).toMatchObject({
        sub: 'u-1',
        orgId: 'org-own',
        orgRole: 'OWNER',
        type: 'ACCESS',
      });
      expect(view.expiresIn).toBe(900);
      expect(refreshToken).toBe('refresh-1');
      expect(refreshTokens.issue).toHaveBeenCalledWith(
        'u-1',
        'org-own',
        undefined,
        undefined,
        undefined,
      );
    });

    it('gives the same answer for an unknown email and a wrong password', async () => {
      const failure = (promise: Promise<unknown>) =>
        promise.then(
          () => null,
          (error: Error) => error,
        );
      const [unknown, wrong] = await Promise.all([
        failure(
          setup({ user: null }).service.login({ email: 'nobody@test.local', password: PASSWORD }),
        ),
        failure(setup().service.login({ email: 'dev@test.local', password: 'Wrong@Pass1' })),
      ]);
      expect(unknown).toBeInstanceOf(UnauthorizedException);
      expect(wrong).toBeInstanceOf(UnauthorizedException);
      expect(unknown?.message).toBe(wrong?.message);
    });

    it('counts a wrong password, forgets it after a good one, and asks before checking', async () => {
      const { service, attempts } = setup({
        memberships: [{ role: 'OWNER', organization: personal }],
      });
      const email = 'dev@test.local';
      await expect(service.login({ email, password: 'wrong' })).rejects.toThrow();
      expect(attempts.failed).toHaveBeenCalledWith(email, expect.objectContaining({ id: 'u-1' }));
      expect(attempts.clear).not.toHaveBeenCalled();
      await service.login({ email, password: PASSWORD });
      expect(attempts.clear).toHaveBeenCalledWith(email);

      attempts.assertAllowed.mockRejectedValue(new Error('blocked'));
      await expect(service.login({ email, password: PASSWORD })).rejects.toThrow('blocked');
    });

    it('refuses a locked account even with the right password', async () => {
      const { service } = setup({ user: makeUser({ status: 'LOCKED' }) });
      await expect(service.login({ email: 'dev@test.local', password: PASSWORD })).rejects.toThrow(
        'Tài khoản đang bị khóa',
      );
    });

    it('creates a workspace on first login for an account without one', async () => {
      const { service, prisma } = setup({ memberships: [] });
      const { view } = await service.login({ email: 'dev@test.local', password: PASSWORD });
      expect(prisma.organization.create).toHaveBeenCalled();
      expect(view.organization).toMatchObject({ id: 'org-new', role: 'OWNER' });
    });
  });

  describe('register', () => {
    it('refuses an email that already has an account', async () => {
      const { service } = setup();
      await expect(
        service.register({ email: 'dev@test.local', password: PASSWORD, fullName: 'Dev' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('creates the user, an owned workspace, without accepting pending invitations', async () => {
      const { service, tx, audit } = setup({ user: null });
      const { view } = await service.register({
        email: 'new@test.local',
        password: PASSWORD,
        fullName: 'Nguyễn Văn A',
      });
      const created = tx.user.create.mock.calls[0][0].data;
      expect(created.passwordHash).not.toBe(PASSWORD);
      expect(await bcrypt.compare(PASSWORD, created.passwordHash)).toBe(true);
      expect(tx.teamMember.updateMany).not.toHaveBeenCalled();
      expect(audit.record).toHaveBeenCalled();
      expect(view.organization.role).toBe('OWNER');
    });
  });

  describe('refresh', () => {
    it('answers 401 without a refresh token', async () => {
      await expect(setup().service.refresh(undefined)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('rotates the token and keeps the organization of the session', async () => {
      const { service } = setup({ membershipInOrg: { role: 'DEVELOPER', organization: acme } });
      const { view, refreshToken } = await service.refresh('refresh-1');
      expect(refreshToken).toBe('refresh-2');
      expect(view.organization).toMatchObject({ id: 'org-acme', role: 'DEVELOPER' });
    });

    it('remembers the language of the session for emails, writing only when it changes', async () => {
      const { service, prisma } = setup({
        memberships: [{ role: 'OWNER', organization: personal }],
      });
      const update = jest.fn().mockResolvedValue({});
      Object.assign(prisma.user, { update });
      const using = (locale: 'vi' | 'ko') =>
        RequestContext.run({ correlationId: 'c', clientIp: '127.0.0.1', locale }, () =>
          service.refresh('refresh-1'),
        );
      await using('vi');
      expect(update).not.toHaveBeenCalled();
      await using('ko');
      expect(update).toHaveBeenCalledWith({ where: { id: 'u-1' }, data: { locale: 'ko' } });
    });

    it('passes on a missing refresh token when another tab already rotated the cookie', async () => {
      const { service, refreshTokens } = setup({
        membershipInOrg: { role: 'DEVELOPER', organization: acme },
      });
      refreshTokens.rotate.mockResolvedValueOnce({
        session: { userId: 'u-1', orgId: 'org-acme', familyId: 'fam-1' },
        token: null,
      } as never);
      const { view, refreshToken } = await service.refresh('refresh-1');
      expect(refreshToken).toBeNull();
      expect(view.accessToken).toEqual(expect.any(String));
    });

    it('falls back to the default organization when the member was removed', async () => {
      const { service } = setup({
        membershipInOrg: null,
        memberships: [{ role: 'OWNER', organization: personal }],
      });
      const { view } = await service.refresh('refresh-1');
      expect(view.organization.id).toBe('org-own');
    });

    it('explains a detected token reuse', async () => {
      const { service } = setup({ rotateError: new RefreshTokenError('reused') });
      await expect(service.refresh('stolen')).rejects.toThrow(/dùng lại/);
    });

    it('refuses a user who was locked since the last refresh', async () => {
      const { service } = setup({ user: makeUser({ status: 'LOCKED' }) });
      await expect(service.refresh('refresh-1')).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('switching organization', () => {
    it('refuses an organization the user is not a member of', async () => {
      const { service, refreshTokens } = setup({ membershipInOrg: null });
      await expect(service.switchOrganization('u-1', 'org-x', 'refresh-1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(refreshTokens.rotate).not.toHaveBeenCalled();
    });

    it('rotates the refresh token into the new organization', async () => {
      const { service, refreshTokens } = setup({
        membershipInOrg: { role: 'VIEWER', organization: acme },
      });
      const { view } = await service.switchOrganization('u-1', 'org-acme', 'refresh-1');
      expect(refreshTokens.rotate).toHaveBeenCalledWith('refresh-1', 'org-acme');
      expect(view.permissions).not.toContain('apikey:write');
    });
  });

  describe('changing the password', () => {
    const current = { userId: 'u-1', email: 'dev@test.local', orgId: 'org-acme' } as AuthUser;
    const dto = { currentPassword: PASSWORD, newPassword: 'Another1Pass' };
    const inAcme = { membershipInOrg: { role: 'DEVELOPER', organization: acme } };

    it('ends the other sessions and goes on with a new one in the same organization', async () => {
      const { service, tx, refreshTokens, jwt } = setup(inAcme);
      refreshTokens.revoke.mockResolvedValue({ userId: 'u-1', factor: 'proved' });
      const { view, refreshToken } = await service.changePassword(current, dto, 'refresh-1');
      const { data } = tx.user.update.mock.calls[0][0];
      expect(data.sessionVersion).toEqual({ increment: 1 });
      expect(await bcrypt.compare(dto.newPassword, data.passwordHash)).toBe(true);
      expect(refreshTokens.revoke).toHaveBeenCalledWith('refresh-1');
      expect(refreshToken).toBe('refresh-1');
      expect(jwt.verify(view.accessToken)).toMatchObject({
        orgId: 'org-acme',
        sessionVersion: 4,
        factor: 'proved',
      });
    });

    it("does not take the second factor over from somebody else's cookie", async () => {
      const { service, refreshTokens, jwt } = setup(inAcme);
      refreshTokens.revoke.mockResolvedValue({ userId: 'u-2', factor: 'proved' });
      const { view } = await service.changePassword(current, dto, 'refresh-1');
      expect(jwt.verify(view.accessToken)).not.toHaveProperty('factor');
    });

    it('changes nothing when the current password is wrong', async () => {
      const { service, tx, refreshTokens } = setup(inAcme);
      const wrong = { ...dto, currentPassword: 'nope' };
      await expect(service.changePassword(current, wrong, 'refresh-1')).rejects.toThrow(
        BadRequestException,
      );
      expect(tx.user.update).not.toHaveBeenCalled();
      expect(refreshTokens.revoke).not.toHaveBeenCalled();
    });
  });

  it('logout blacklists the access token and revokes the refresh token', async () => {
    const { service, redis, refreshTokens } = setup();
    await service.logout('access-1', 'refresh-1');
    expect(redis.blacklistToken).toHaveBeenCalledWith('access-1', 900);
    expect(refreshTokens.revoke).toHaveBeenCalledWith('refresh-1');
  });
});

describe('makeOrgSlug', () => {
  it('turns Vietnamese names into a URL-safe slug with a random suffix', () => {
    expect(makeOrgSlug('Đặng Thị Hồng Nhung')).toMatch(/^dang-thi-hong-nhung-[0-9a-f]{6}$/);
  });

  it('never returns an empty base', () => {
    expect(makeOrgSlug('!!!')).toMatch(/^org-[0-9a-f]{6}$/);
  });
});
