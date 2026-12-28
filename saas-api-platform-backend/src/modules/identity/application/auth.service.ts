import { requireCurrentFactor, verifyAdminFactor } from '../../../shared/auth/admin-mfa';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  MemberRole,
  MemberStatus,
  Organization,
  Prisma,
  User,
  UserRole,
  UserStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes, randomUUID } from 'crypto';
import { AuditService } from '../../../shared/audit/audit.service';
import { AuthUser } from '../../../shared/auth/auth-user';
import { AccessTokenClaims } from '../../../shared/auth/jwt.strategy';
import { Permission, permissionsFor } from '../../../shared/auth/permissions';
import { RequestContext } from '../../../shared/http/request-context';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { ExternalProfile, OAuthRefused } from '../domain/oauth';
import { RefreshTokenError, RefreshTokenStore } from '../infrastructure/refresh-token.store';
import { ChangePasswordDto, LoginDto, RegisterDto } from '../presentation/http/dto/auth.dto';
import { LoginAttempts } from './login-attempts.service';
import { t } from '../../../shared/i18n/translate';

export const BCRYPT_COST = 12;

// Real hash of a throwaway value, used to keep login timing constant.
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer', BCRYPT_COST);

/** What the SPA needs after login/refresh. The refresh token travels in an httpOnly cookie. */
export interface SessionView {
  accessToken: string;
  expiresIn: number;
  userId: string;
  email: string;
  fullName: string;
  role: User['role'];
  organization: { id: string; name: string; slug: string; role: MemberRole; suspended: boolean };
  permissions: readonly Permission[];
  verificationRequired: boolean;
}

export interface IssuedSession {
  view: SessionView;
  /** Null when a concurrent refresh already rotated the cookie: keep the one the browser has. */
  refreshToken: string | null;
}

/** URL-safe organization slug derived from an email or a name, plus a random suffix. */
export function makeOrgSlug(source: string): string {
  const base =
    source
      .toLowerCase()
      .replace(/đ/g, 'd')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'org';
  return `${base}-${randomBytes(3).toString('hex')}`;
}

type MembershipWithOrg = { role: MemberRole; organization: Organization };

@Injectable()
export class AuthService {
  private readonly accessTtlSeconds: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly redis: RedisService,
    private readonly refreshTokens: RefreshTokenStore,
    private readonly audit: AuditService,
    private readonly config: ConfigService,
    private readonly attempts: LoginAttempts,
  ) {
    this.accessTtlSeconds = Number(config.get('JWT_ACCESS_TTL_SECONDS', 900));
  }

  /** Creates the user, a personal organization they own, without activating invitations. */
  async register(dto: RegisterDto): Promise<IssuedSession> {
    if (await this.prisma.user.findUnique({ where: { email: dto.email } })) {
      throw new ConflictException(t('auth.email_taken'));
    }
    const { email, fullName } = dto;
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);
    return this.createAccount({ email, fullName, passwordHash });
  }

  /**
   * Signs in who GitHub or Google vouches for: the account they used before, else the one with
   * the same email address, else a new one.
   */
  async loginWithProvider(profile: ExternalProfile): Promise<IssuedSession> {
    const { provider, providerId } = profile;
    const linked = await this.prisma.oAuthAccount.findUnique({
      where: { provider_providerId: { provider, providerId } },
      select: { user: true },
    });
    const email = profile.email?.trim().toLowerCase();
    if (!linked && (!email || email.length > 64)) throw new OAuthRefused('email');
    const user = linked?.user ?? (await this.prisma.user.findUnique({ where: { email } }));
    if (!user) {
      return this.createAccount({
        email: email!,
        fullName: profile.fullName.trim().slice(0, 100) || email!.split('@')[0],
        // Nobody knows this password. "Forgot password" sets a real one.
        passwordHash: await bcrypt.hash(randomBytes(32).toString('hex'), BCRYPT_COST),
        verifiedAt: new Date(),
        oauthAccounts: { create: { provider, providerId } },
      });
    }
    if (user.isDeleted || user.status !== UserStatus.ACTIVE) throw new OAuthRefused('locked');
    // The provider does not ask for the authenticator code this platform requires.
    if (user.role === UserRole.ADMIN) throw new OAuthRefused('admin');
    const actor = { userId: user.id, email: user.email };
    if (!linked) {
      // Somebody else may have signed up with this address, waiting for its owner to join them.
      if (!user.verifiedAt) throw new OAuthRefused('unverified');
      await this.prisma.$transaction(async (tx) => {
        await tx.oAuthAccount.create({ data: { userId: user.id, provider, providerId } });
        await this.audit.record(
          actor,
          {
            action: 'OAUTH_LINKED',
            resourceType: 'USER',
            resourceId: user.id,
            description: provider,
          },
          tx,
        );
      });
    }
    const membership = await this.defaultMembership(user);
    await this.audit.record(
      { ...actor, orgId: membership.organization.id },
      { action: 'LOGIN', resourceType: 'AUTH', resourceId: user.id, description: provider },
    );
    return this.startSession(user, membership);
  }

  async login(dto: LoginDto): Promise<IssuedSession> {
    await this.attempts.assertAllowed(dto.email);
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const valid = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || user.isDeleted || !valid) {
      await this.attempts.failed(dto.email, user);
      throw new UnauthorizedException(t('auth.invalid_credentials'));
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException(t('auth.account_locked'));
    }
    const factor = await verifyAdminFactor(this.config, this.redis, user, dto.otp).catch(
      async (error: unknown) => {
        if (dto.otp) await this.attempts.failed(dto.email, user, 'code');
        throw error;
      },
    );
    await this.attempts.clear(dto.email);
    const membership = await this.defaultMembership(user);
    await this.audit.record(
      { userId: user.id, email: user.email, orgId: membership.organization.id },
      { action: 'LOGIN', resourceType: 'AUTH', resourceId: user.id },
    );
    await this.rememberLocale(user);
    return this.startSession(user, membership, factor);
  }

  async refresh(refreshToken: string | undefined): Promise<IssuedSession> {
    const { session, token } = await this.rotate(refreshToken);
    const user = await this.activeUser(session.userId);
    requireCurrentFactor(this.config, user, session.factor);
    if ((user.sessionVersion ?? 0) !== (session.version ?? 0))
      throw new UnauthorizedException(t('auth.token_revoked'));
    // The member may have been removed from that organization since the last refresh.
    const membership =
      (await this.membership(user.id, session.orgId)) ?? (await this.defaultMembership(user));
    await this.rememberLocale(user);
    return { view: this.buildView(user, membership, session.factor), refreshToken: token };
  }

  async switchOrganization(
    userId: string,
    organizationId: string,
    refreshToken: string | undefined,
  ): Promise<IssuedSession> {
    const membership = await this.membership(userId, organizationId);
    if (!membership) throw new ForbiddenException(t('auth.not_member'));
    const { session, token } = await this.rotate(refreshToken, organizationId);
    const user = await this.activeUser(userId);
    requireCurrentFactor(this.config, user, session.factor);
    if (session.userId !== userId || (user.sessionVersion ?? 0) !== (session.version ?? 0))
      throw new UnauthorizedException(t('auth.token_revoked'));
    return { view: this.buildView(user, membership, session.factor), refreshToken: token };
  }

  /**
   * Sets a new password and signs every other session out. The one that asked goes
   * on with a new token pair.
   */
  async changePassword(
    current: AuthUser,
    dto: ChangePasswordDto,
    refreshToken: string | undefined,
  ): Promise<IssuedSession> {
    const user = await this.activeUser(current.userId);
    if (!(await bcrypt.compare(dto.currentPassword, user.passwordHash))) {
      throw new BadRequestException(t('user.wrong_password'));
    }
    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_COST);
    const updated = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: user.id },
        data: { sessionVersion: { increment: 1 }, passwordHash },
      });
      await this.audit.record(
        current,
        { action: 'PASSWORD_CHANGED', resourceType: 'USER', resourceId: user.id },
        tx,
      );
      return updated;
    });
    // An administrator proved the second factor when this session began.
    const old = refreshToken ? await this.refreshTokens.revoke(refreshToken) : null;
    const factor = old?.userId === user.id ? old.factor : undefined;
    const membership =
      (await this.membership(user.id, current.orgId)) ?? (await this.defaultMembership(user));
    return this.startSession(updated, membership, factor);
  }

  async logout(accessToken?: string, refreshToken?: string): Promise<void> {
    if (accessToken) await this.redis.blacklistToken(accessToken, this.accessTtlSeconds);
    if (refreshToken) await this.refreshTokens.revoke(refreshToken);
  }

  get refreshCookieMaxAgeMs(): number {
    return this.refreshTokens.maxAgeMs;
  }

  // ---- internals ------------------------------------------------------------

  private async createAccount(
    account: Pick<
      Prisma.UserCreateInput,
      'email' | 'fullName' | 'passwordHash' | 'verifiedAt' | 'oauthAccounts'
    >,
  ): Promise<IssuedSession> {
    const { user, membership } = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { ...account, locale: RequestContext.getLocale(), createdBy: 'SELF_REGISTER' },
      });
      const organization = await tx.organization.create({
        data: {
          name: `${user.fullName}'s workspace`,
          slug: makeOrgSlug(user.email.split('@')[0]),
          ownerId: user.id,
          createdBy: user.email,
          members: {
            create: {
              userId: user.id,
              invitedEmail: user.email,
              role: MemberRole.OWNER,
              status: MemberStatus.ACTIVE,
            },
          },
        },
      });
      await this.audit.record(
        { userId: user.id, email: user.email, orgId: organization.id },
        { action: 'REGISTER', resourceType: 'USER', resourceId: user.id },
        tx,
      );
      return { user, membership: { role: MemberRole.OWNER, organization } };
    });
    return this.startSession(user, membership);
  }

  /** Emails about invoices or tickets are written later, without a request to ask. */
  private async rememberLocale(user: User): Promise<void> {
    const locale = RequestContext.getLocale();
    if (user.locale !== locale)
      await this.prisma.user.update({ where: { id: user.id }, data: { locale } });
  }

  private async startSession(
    user: User,
    membership: MembershipWithOrg,
    factor?: string,
  ): Promise<IssuedSession> {
    const refreshToken = await this.refreshTokens.issue(
      user.id,
      membership.organization.id,
      undefined,
      user.sessionVersion,
      factor,
    );
    return { view: this.buildView(user, membership, factor), refreshToken };
  }

  private buildView(user: User, membership: MembershipWithOrg, factor?: string): SessionView {
    const claims: AccessTokenClaims = {
      sessionVersion: user.sessionVersion,
      factor,
      sub: user.id,
      email: user.email,
      role: user.role,
      orgId: membership.organization.id,
      orgRole: membership.role,
      type: 'ACCESS',
    };
    return {
      verificationRequired: this.config.get('NODE_ENV') === 'production' && !user.verifiedAt,
      accessToken: this.jwt.sign(claims, { expiresIn: this.accessTtlSeconds, jwtid: randomUUID() }),
      expiresIn: this.accessTtlSeconds,
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      organization: {
        id: membership.organization.id,
        name: membership.organization.name,
        slug: membership.organization.slug,
        role: membership.role,
        suspended: Boolean(membership.organization.suspendedAt),
      },
      permissions: permissionsFor({ role: user.role, orgRole: membership.role }),
    };
  }

  private async rotate(token: string | undefined, nextOrgId?: string) {
    if (!token) throw new UnauthorizedException(t('auth.session_expired'));
    try {
      return await this.refreshTokens.rotate(token, nextOrgId);
    } catch (error) {
      if (error instanceof RefreshTokenError) {
        throw new UnauthorizedException(
          error.reason === 'reused' ? t('auth.session_reused') : t('auth.session_expired'),
        );
      }
      throw error;
    }
  }

  private async activeUser(userId: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.isDeleted || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException(t('auth.invalid_account'));
    }
    return user;
  }

  private membership(userId: string, organizationId: string): Promise<MembershipWithOrg | null> {
    return this.prisma.teamMember.findFirst({
      where: {
        userId,
        organizationId,
        status: MemberStatus.ACTIVE,
        isDeleted: false,
        organization: { isDeleted: false },
      },
      select: { role: true, organization: true },
    });
  }

  /** The organization a session starts in: the one the user owns, else the oldest membership. */
  private async defaultMembership(user: User): Promise<MembershipWithOrg> {
    const memberships = await this.prisma.teamMember.findMany({
      where: {
        userId: user.id,
        status: MemberStatus.ACTIVE,
        isDeleted: false,
        organization: { isDeleted: false },
      },
      select: { role: true, organization: true },
      orderBy: { createdAt: 'asc' },
    });
    const chosen = memberships.find((m) => m.role === MemberRole.OWNER) ?? memberships[0];
    if (chosen) return chosen;

    // Accounts created outside the sign-up flow get a workspace on first login.
    const organization = await this.prisma.organization.create({
      data: {
        name: `${user.fullName}'s workspace`,
        slug: makeOrgSlug(user.email.split('@')[0]),
        ownerId: user.id,
        members: {
          create: {
            userId: user.id,
            invitedEmail: user.email,
            role: MemberRole.OWNER,
            status: MemberStatus.ACTIVE,
          },
        },
      },
    });
    return { role: MemberRole.OWNER, organization };
  }
}
