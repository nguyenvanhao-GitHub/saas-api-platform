import { requireCurrentFactor, verifyAdminFactor } from '../../../shared/auth/admin-mfa';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { MemberRole, MemberStatus, Organization, User, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes, randomUUID } from 'crypto';
import { AuditService } from '../../../shared/audit/audit.service';
import { AccessTokenClaims } from '../../../shared/auth/jwt.strategy';
import { Permission, permissionsFor } from '../../../shared/auth/permissions';
import { RequestContext } from '../../../shared/http/request-context';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { RefreshTokenError, RefreshTokenStore } from '../infrastructure/refresh-token.store';
import { LoginDto, RegisterDto } from '../presentation/http/dto/auth.dto';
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
  organization: { id: string; name: string; slug: string; role: MemberRole };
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
  ) {
    this.accessTtlSeconds = Number(config.get('JWT_ACCESS_TTL_SECONDS', 900));
  }

  /** Creates the user, a personal organization they own, without activating invitations. */
  async register(dto: RegisterDto): Promise<IssuedSession> {
    if (await this.prisma.user.findUnique({ where: { email: dto.email } })) {
      throw new ConflictException(t('auth.email_taken'));
    }
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);

    const { user, membership } = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: dto.email,
          passwordHash,
          fullName: dto.fullName,
          locale: RequestContext.getLocale(),
          createdBy: 'SELF_REGISTER',
        },
      });
      const organization = await tx.organization.create({
        data: {
          name: `${dto.fullName}'s workspace`,
          slug: makeOrgSlug(dto.email.split('@')[0]),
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

  async login(dto: LoginDto): Promise<IssuedSession> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    const valid = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || user.isDeleted || !valid) {
      throw new UnauthorizedException(t('auth.invalid_credentials'));
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException(t('auth.account_locked'));
    }
    const factor = await verifyAdminFactor(this.config, this.redis, user, dto.otp);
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

  async logout(accessToken?: string, refreshToken?: string): Promise<void> {
    if (accessToken) await this.redis.blacklistToken(accessToken, this.accessTtlSeconds);
    if (refreshToken) await this.refreshTokens.revoke(refreshToken);
  }

  get refreshCookieMaxAgeMs(): number {
    return this.refreshTokens.maxAgeMs;
  }

  // ---- internals ------------------------------------------------------------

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
