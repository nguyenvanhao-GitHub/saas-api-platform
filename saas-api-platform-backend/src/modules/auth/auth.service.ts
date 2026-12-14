import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../core/prisma/prisma.service';
import { RedisService } from '../../core/redis/redis.service';
import { generateSecretKey } from '../../core/utils/crypto.util';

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

  async register(body: { email: string; password: string; fullName: string }) {
    const email = (body.email || '').trim().toLowerCase();
    if (!email || !body.password || !body.fullName) {
      throw new BadRequestException('Email, password, and fullName are required');
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing && !existing.isDeleted) {
      throw new ConflictException('Email đã được đăng ký trước đó');
    }

    const passwordHash = await bcrypt.hash(body.password, 10);
    const apiKey = generateSecretKey('sk_live_');

    const user = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        fullName: body.fullName.trim(),
        role: 'ROLE_DEVELOPER',
        apiKey,
        status: 'ACTIVE',
        createdBy: 'SELF_REGISTER',
      },
    });

    await this.prisma.apiKey.create({
      data: {
        userId: user.id,
        keyName: 'Primary Production Key',
        apiKey,
        scopes: 'read:all,write:all',
        rateLimitPerMinute: 60,
        isActive: true,
        createdBy: user.email,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        userEmail: user.email,
        action: 'REGISTER',
        resourceType: 'USER',
        resourceId: user.id,
        description: `Đăng ký tài khoản Developer mới (${user.email})`,
      },
    });

    return this.issueTokens(user);
  }

  async login(body: { email: string; password: string }) {
    const email = (body.email || '').trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.isDeleted) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }
    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Tài khoản đang bị khóa');
    }

    const valid = await bcrypt.compare(body.password || '', user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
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

  async socialLogin(body: {
    provider: string;
    email: string;
    fullName: string;
  }) {
    const email = (body.email || '').trim().toLowerCase();
    if (!email) {
      throw new BadRequestException('Social email is required');
    }

    let user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      const apiKey = generateSecretKey('sk_live_');
      const randomPass = await bcrypt.hash(generateSecretKey('oauth_'), 10);
      user = await this.prisma.user.create({
        data: {
          email,
          passwordHash: randomPass,
          fullName: body.fullName || email.split('@')[0],
          role: 'ROLE_DEVELOPER',
          apiKey,
          status: 'ACTIVE',
          createdBy: `OAUTH_${body.provider || 'SOCIAL'}`,
        },
      });
      await this.prisma.apiKey.create({
        data: {
          userId: user.id,
          keyName: `${body.provider || 'Social'} Primary Key`,
          apiKey,
          scopes: 'read:all,write:all',
          rateLimitPerMinute: 60,
          isActive: true,
        },
      });
    }

    return this.issueTokens(user);
  }

  async refreshToken(refreshToken: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }
    if (await this.redis.isTokenBlacklisted(refreshToken)) {
      throw new UnauthorizedException('Token đã bị thu hồi');
    }

    try {
      const decoded = this.jwt.verify<{ sub: string }>(refreshToken);
      const user = await this.prisma.user.findUnique({
        where: { id: decoded.sub },
      });
      if (!user || user.isDeleted || user.status !== 'ACTIVE') {
        throw new UnauthorizedException('Tài khoản không hợp lệ');
      }
      return this.issueTokens(user);
    } catch {
      throw new UnauthorizedException('Refresh token không hợp lệ hoặc hết hạn');
    }
  }

  async logout(token?: string) {
    if (token) {
      await this.redis.blacklistToken(token, this.ttlSeconds);
    }
  }

  private issueTokens(user: {
    id: string;
    email: string;
    fullName: string;
    role: string;
    apiKey: string | null;
  }) {
    const accessToken = this.jwt.sign(
      { sub: user.id, email: user.email, role: user.role, type: 'ACCESS' },
      { expiresIn: this.ttlSeconds },
    );
    const refreshToken = this.jwt.sign(
      { sub: user.id, email: user.email, role: user.role, type: 'REFRESH' },
      { expiresIn: this.ttlSeconds * 7 },
    );

    return {
      accessToken,
      refreshToken,
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      apiKey: user.apiKey || '',
    };
  }
}
