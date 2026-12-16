import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { User, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { JwtClaims } from '../../../shared/auth/jwt.strategy';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { RedisService } from '../../../shared/redis/redis.service';
import { generateSecretKey } from '../../../shared/utils/crypto.util';
import { LoginDto, RegisterDto } from '../presentation/http/dto/auth.dto';

export const BCRYPT_COST = 12;

// Real hash of a throwaway value, used to keep login timing constant.
const DUMMY_HASH = bcrypt.hashSync('timing-equalizer', BCRYPT_COST);

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  userId: string;
  email: string;
  fullName: string;
  role: User['role'];
  apiKey: string;
}

@Injectable()
export class AuthService {
  private readonly ttlSeconds: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly redis: RedisService,
    config: ConfigService,
  ) {
    this.ttlSeconds = Number(config.get<string>('JWT_TTL_SECONDS', '86400'));
  }

  async register(dto: RegisterDto): Promise<AuthTokens> {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('Email đã được đăng ký trước đó');
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);
    const apiKey = generateSecretKey('sk_live_');
    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: dto.email,
          passwordHash,
          fullName: dto.fullName,
          apiKey,
          createdBy: 'SELF_REGISTER',
        },
      });
      await tx.apiKey.create({
        data: {
          userId: created.id,
          keyName: 'Primary Production Key',
          apiKey,
          rateLimitPerMinute: 60,
          createdBy: created.email,
        },
      });
      await tx.auditLog.create({
        data: {
          userId: created.id,
          userEmail: created.email,
          action: 'REGISTER',
          resourceType: 'USER',
          resourceId: created.id,
          description: `Đăng ký tài khoản mới (${created.email})`,
        },
      });
      return created;
    });

    return this.issueTokens(user);
  }

  async login(dto: LoginDto): Promise<AuthTokens> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    // Compare against a dummy hash when the user does not exist so response
    // time does not reveal which emails are registered.
    const hash = user?.passwordHash ?? DUMMY_HASH;
    const valid = await bcrypt.compare(dto.password, hash);
    if (!user || user.isDeleted || !valid) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }
    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Tài khoản đang bị khóa');
    }

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        userEmail: user.email,
        action: 'LOGIN',
        resourceType: 'AUTH',
        resourceId: user.id,
        description: `Đăng nhập thành công (${user.email})`,
      },
    });
    return this.issueTokens(user);
  }

  async refresh(refreshToken: string): Promise<AuthTokens> {
    if (await this.redis.isTokenBlacklisted(refreshToken)) {
      throw new UnauthorizedException('Token đã bị thu hồi');
    }
    let claims: JwtClaims;
    try {
      claims = this.jwt.verify<JwtClaims>(refreshToken);
    } catch {
      throw new UnauthorizedException('Refresh token không hợp lệ hoặc đã hết hạn');
    }
    if (claims.type !== 'REFRESH') {
      throw new UnauthorizedException('Refresh token không hợp lệ hoặc đã hết hạn');
    }
    const user = await this.prisma.user.findUnique({ where: { id: claims.sub } });
    if (!user || user.isDeleted || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('Tài khoản không hợp lệ');
    }
    return this.issueTokens(user);
  }

  async logout(accessToken?: string): Promise<void> {
    if (accessToken) {
      await this.redis.blacklistToken(accessToken, this.ttlSeconds);
    }
  }

  private issueTokens(user: User): AuthTokens {
    const base = { sub: user.id, email: user.email, role: user.role };
    const accessToken = this.jwt.sign({ ...base, type: 'ACCESS' } satisfies JwtClaims, {
      expiresIn: this.ttlSeconds,
    });
    const refreshToken = this.jwt.sign({ ...base, type: 'REFRESH' } satisfies JwtClaims, {
      expiresIn: this.ttlSeconds * 7,
    });
    return {
      accessToken,
      refreshToken,
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      apiKey: user.apiKey ?? '',
    };
  }
}
