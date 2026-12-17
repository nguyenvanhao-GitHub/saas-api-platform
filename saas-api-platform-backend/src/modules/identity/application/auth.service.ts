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
import { randomBytes } from 'crypto';
import { AuditService } from '../../../shared/audit/audit.service';
import { AccessTokenClaims } from '../../../shared/auth/jwt.strategy';
import { Permission, permissionsFor } from '../../../shared/auth/permissions';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { RefreshTokenError, RefreshTokenStore } from '../infrastructure/refresh-token.store';
import { LoginDto, RegisterDto } from '../presentation/http/dto/auth.dto';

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
    config: ConfigService,
  ) {
    this.accessTtlSeconds = Number(config.get('JWT_ACCESS_TTL_SECONDS', 900));
  }

  /** Creates the user, a personal organization they own, and accepts pending invites. */
  async register(dto: RegisterDto): Promise<IssuedSession> {
    if (await this.prisma.user.findUnique({ where: { email: dto.email } })) {
      throw new ConflictException('Email đã được đăng ký trước đó');
    }
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);

    const { user, membership } = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: dto.email,
          passwordHash,
          fullName: dto.fullName,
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
      // Invitations sent before the person had an account become active now.
      await tx.teamMember.updateMany({
        where: { invitedEmail: user.email, userId: null, isDeleted: false },
        data: { userId: user.id, status: MemberStatus.ACTIVE },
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
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Tài khoản đang bị khóa');
    }
    const membership = await this.defaultMembership(user);
    await this.audit.record(
      { userId: user.id, email: user.email, orgId: membership.organization.id },
      { action: 'LOGIN', resourceType: 'AUTH', resourceId: user.id },
    );
    return this.startSession(user, membership);
  }

  async refresh(refreshToken: string | undefined): Promise<IssuedSession> {
    const { session, token } = await this.rotate(refreshToken);
    const user = await this.activeUser(session.userId);
    // The member may have been removed from that organization since the last refresh.
    const membership =
      (await this.membership(user.id, session.orgId)) ?? (await this.defaultMembership(user));
    return { view: this.buildView(user, membership), refreshToken: token };
  }

  async switchOrganization(
    userId: string,
    organizationId: string,
    refreshToken: string | undefined,
  ): Promise<IssuedSession> {
    const membership = await this.membership(userId, organizationId);
    if (!membership) throw new ForbiddenException('Bạn không thuộc tổ chức này');
    const { token } = await this.rotate(refreshToken, organizationId);
    const user = await this.activeUser(userId);
    return { view: this.buildView(user, membership), refreshToken: token };
  }

  async logout(accessToken?: string, refreshToken?: string): Promise<void> {
    if (accessToken) await this.redis.blacklistToken(accessToken, this.accessTtlSeconds);
    if (refreshToken) await this.refreshTokens.revoke(refreshToken);
  }

  get refreshCookieMaxAgeMs(): number {
    return this.refreshTokens.maxAgeMs;
  }

  // ---- internals ------------------------------------------------------------

  private async startSession(user: User, membership: MembershipWithOrg): Promise<IssuedSession> {
    const refreshToken = await this.refreshTokens.issue(user.id, membership.organization.id);
    return { view: this.buildView(user, membership), refreshToken };
  }

  private buildView(user: User, membership: MembershipWithOrg): SessionView {
    const claims: AccessTokenClaims = {
      sub: user.id,
      email: user.email,
      role: user.role,
      orgId: membership.organization.id,
      orgRole: membership.role,
      type: 'ACCESS',
    };
    return {
      accessToken: this.jwt.sign(claims, { expiresIn: this.accessTtlSeconds }),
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
    if (!token) throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    try {
      return await this.refreshTokens.rotate(token, nextOrgId);
    } catch (error) {
      if (error instanceof RefreshTokenError) {
        throw new UnauthorizedException(
          error.reason === 'reused'
            ? 'Phát hiện phiên đăng nhập bị dùng lại, vui lòng đăng nhập lại'
            : 'Phiên đăng nhập đã hết hạn',
        );
      }
      throw error;
    }
  }

  private async activeUser(userId: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.isDeleted || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Tài khoản không hợp lệ');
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
