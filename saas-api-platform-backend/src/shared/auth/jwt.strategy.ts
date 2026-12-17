import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { MemberRole, UserRole } from '@prisma/client';
import { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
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
  type: 'ACCESS';
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private readonly redis: RedisService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: AccessTokenClaims): Promise<AuthUser> {
    if (payload.type !== 'ACCESS' || !payload.orgId) {
      throw new UnauthorizedException(t('auth.token_invalid'));
    }
    // Logged-out access tokens stay on a deny-list until they would expire anyway.
    const token = ExtractJwt.fromAuthHeaderAsBearerToken()(req);
    if (token && (await this.redis.isTokenBlacklisted(token))) {
      throw new UnauthorizedException(t('auth.token_revoked'));
    }
    return {
      userId: payload.sub,
      email: payload.email,
      role: payload.role,
      orgId: payload.orgId,
      orgRole: payload.orgRole,
    };
  }
}
