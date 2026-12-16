import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { UserRole } from '@prisma/client';
import { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { RedisService } from '../redis/redis.service';
import { AuthUser } from './auth-user';

export interface JwtClaims {
  sub: string;
  email: string;
  role: UserRole;
  type: 'ACCESS' | 'REFRESH';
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

  async validate(req: Request, payload: JwtClaims): Promise<AuthUser> {
    // A refresh token must never be accepted where an access token is expected.
    if (payload.type !== 'ACCESS') {
      throw new UnauthorizedException('Token không hợp lệ');
    }
    const token = ExtractJwt.fromAuthHeaderAsBearerToken()(req);
    if (token && (await this.redis.isTokenBlacklisted(token))) {
      throw new UnauthorizedException('Token đã bị thu hồi');
    }
    return { userId: payload.sub, email: payload.email, role: payload.role };
  }
}
