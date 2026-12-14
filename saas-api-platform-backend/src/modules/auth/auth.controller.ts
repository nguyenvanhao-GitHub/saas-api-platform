import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthUserPayload,
  CurrentUser,
  JwtAuthGuard,
} from '../../core/auth/auth-guards';
import { ok } from '../../core/http/api-response';
import { PrismaService } from '../../core/prisma/prisma.service';
import { generateSecretKey, maskApiKey } from '../../core/utils/crypto.util';
import { AuthService } from './auth.service';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new Developer account' })
  async register(
    @Body() body: { email: string; password: string; fullName: string },
  ) {
    return ok(
      await this.authService.register(body),
      'Đăng ký tài khoản thành công',
    );
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate and obtain JWT access & refresh tokens' })
  async login(@Body() body: { email: string; password: string }) {
    return ok(await this.authService.login(body), 'Đăng nhập thành công');
  }

  @Post('social-login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Social login via Google or GitHub' })
  async socialLogin(
    @Body() body: { provider: string; email: string; fullName: string },
  ) {
    return ok(
      await this.authService.socialLogin(body),
      'Đăng nhập mạng xã hội thành công',
    );
  }

  @Post('refresh-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh JWT access token' })
  async refreshToken(@Body() body: { refreshToken: string }) {
    return ok(
      await this.authService.refreshToken(body.refreshToken),
      'Làm mới Token thành công',
    );
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout and blacklist token in Redis' })
  async logout(@Headers('authorization') authHeader?: string) {
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : undefined;
    await this.authService.logout(token);
    return ok(null, 'Đăng xuất thành công');
  }
}

@ApiTags('API Keys')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api-keys')
export class ApiKeyController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'List current user API keys' })
  async list(@CurrentUser() user: AuthUserPayload) {
    const keys = await this.prisma.apiKey.findMany({
      where: { userId: user.userId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
    return ok(
      keys.map((k) => ({
        ...k,
        maskedKey: maskApiKey(k.apiKey),
      })),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new scoped API key' })
  async create(
    @CurrentUser() user: AuthUserPayload,
    @Body()
    body: {
      keyName: string;
      scopes?: string;
      ipWhitelist?: string;
      rateLimitPerMinute?: number;
      expiresAt?: string;
    },
  ) {
    const keyVal = generateSecretKey('sk_live_');
    const created = await this.prisma.apiKey.create({
      data: {
        userId: user.userId,
        keyName: body.keyName || 'API Key',
        apiKey: keyVal,
        scopes: body.scopes || 'read:all,write:all',
        ipWhitelist: body.ipWhitelist || null,
        rateLimitPerMinute: Number(body.rateLimitPerMinute) || 60,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
        isActive: true,
        createdBy: user.email,
      },
    });
    return ok(
      { ...created, maskedKey: maskApiKey(created.apiKey) },
      'Tạo API Key thành công',
    );
  }

  @Patch(':id/toggle')
  @ApiOperation({ summary: 'Enable or pause an API key' })
  async toggle(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    const existing = await this.prisma.apiKey.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('API Key không tồn tại');

    const updated = await this.prisma.apiKey.update({
      where: { id },
      data: { isActive: !existing.isActive },
    });
    return ok({ ...updated, maskedKey: maskApiKey(updated.apiKey) });
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Revoke and soft-delete an API key' })
  async remove(@CurrentUser() user: AuthUserPayload, @Param('id') id: string) {
    const existing = await this.prisma.apiKey.findFirst({
      where: { id, userId: user.userId, isDeleted: false },
    });
    if (!existing) throw new NotFoundException('API Key không tồn tại');

    await this.prisma.apiKey.update({
      where: { id },
      data: { isDeleted: true, isActive: false },
    });
    return ok(null, 'Đã xóa API Key');
  }
}
