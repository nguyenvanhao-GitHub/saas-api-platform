import { requireCurrentFactor } from './admin-mfa';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { MemberRole, UserRole } from '@prisma/client';
import { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { AuthUser } from './auth-user';
import { t } from '../i18n/translate';

/** Claims of the short-lived access token. Refresh tokens are opaque, not JWTs. */
export interface AccessTokenClaims {
  sub: string;
  email: string;
  role: UserRole;
  orgId: string;
  orgRole: MemberRole;
  sessionVersion?: number;
  factor?: string;
  type: 'ACCESS';
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly config: ConfigService,
    private readonly redis: RedisService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: AccessTokenClaims): Promise<AuthUser> {
    const token = ExtractJwt.fromAuthHeaderAsBearerToken()(req);
    return this.authorize(token, payload);
  }
  async authorize(token: string | null, payload: AccessTokenClaims): Promise<AuthUser> {
    if (payload.type !== 'ACCESS' || !payload.orgId) {
      throw new UnauthorizedException(t('auth.token_invalid'));
    }
    requireCurrentFactor(this.config, { id: payload.sub, role: payload.role }, payload.factor);
    const member = await this.prisma.teamMember.findFirst({
      where: {
        userId: payload.sub,
        organizationId: payload.orgId,
        role: payload.orgRole,
        isDeleted: false,
        status: 'ACTIVE',
        user: {
          isDeleted: false,
          status: 'ACTIVE',
          role: payload.role,
          sessionVersion: payload.sessionVersion ?? 0,
        },
        organization: { isDeleted: false },
      },
      select: { id: true, user: { select: { verifiedAt: true } } },
    });
    if (!member?.user || !token || (await this.redis.isTokenBlacklisted(token))) {
      throw new UnauthorizedException(t('auth.token_revoked'));
    }
    return {
      verificationRequired: this.config.get('NODE_ENV') === 'production' && !member.user.verifiedAt,
      userId: payload.sub,
      email: payload.email,
      role: payload.role,
      orgId: payload.orgId,
      orgRole: payload.orgRole,
    };
  }
}
