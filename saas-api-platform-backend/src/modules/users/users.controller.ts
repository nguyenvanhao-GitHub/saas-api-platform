import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as bcrypt from 'bcryptjs';
import { Request } from 'express';
import {
  AuthUserPayload,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../../core/auth/auth-guards';
import { ok, toPageResponse } from '../../core/http/api-response';
import { PrismaService } from '../../core/prisma/prisma.service';
import { generateSecretKey, maskApiKey } from '../../core/utils/crypto.util';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  private sanitizeUser(u: any) {
    const { passwordHash, ...rest } = u;
    return rest;
  }

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile' })
  async getMe(@CurrentUser() current: AuthUserPayload) {
    const user = await this.prisma.user.findUnique({
      where: { id: current.userId },
    });
    if (!user || user.isDeleted) throw new NotFoundException('User not found');
    return ok(this.sanitizeUser(user));
  }

  @Put('me')
  @ApiOperation({ summary: 'Update profile name' })
  async updateMe(
    @CurrentUser() current: AuthUserPayload,
    @Body() body: { fullName: string },
  ) {
    const updated = await this.prisma.user.update({
      where: { id: current.userId },
      data: { fullName: (body.fullName || '').trim(), updatedBy: current.email },
    });
    return ok(this.sanitizeUser(updated), 'Cập nhật hồ sơ thành công');
  }

  @Post('change-password')
  @ApiOperation({ summary: 'Change current password' })
  async changePassword(
    @CurrentUser() current: AuthUserPayload,
    @Body() body: { currentPassword: string; newPassword: string },
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: current.userId },
    });
    if (!user) throw new NotFoundException('User not found');

    const match = await bcrypt.compare(
      body.currentPassword || '',
      user.passwordHash,
    );
    if (!match) {
      throw new BadRequestException('Mật khẩu hiện tại không đúng');
    }

    const nextHash = await bcrypt.hash(body.newPassword, 10);
    await this.prisma.user.update({
      where: { id: current.userId },
      data: { passwordHash: nextHash },
    });
    return ok(null, 'Đổi mật khẩu thành công');
  }

  @Post('regenerate-api-key')
  @ApiOperation({ summary: 'Rotate primary API key and log history' })
  async rotateApiKey(
    @CurrentUser() current: AuthUserPayload,
    @Req() req: Request,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: current.userId },
    });
    if (!user) throw new NotFoundException('User not found');

    const newKey = generateSecretKey('sk_live_');
    await this.prisma.apiKeyRotation.create({
      data: {
        userId: user.id,
        oldApiKeyMasked: maskApiKey(user.apiKey),
        ipAddress: req.ip || '127.0.0.1',
      },
    });

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { apiKey: newKey },
    });

    await this.prisma.apiKey.create({
      data: {
        userId: user.id,
        keyName: 'Rotated Primary Key',
        apiKey: newKey,
        scopes: 'read:all,write:all',
        rateLimitPerMinute: 60,
        isActive: true,
      },
    });

    return ok(this.sanitizeUser(updated), 'Đã xoay vòng API Key mới');
  }

  @Get()
  @Roles('ROLE_ADMIN')
  @ApiOperation({ summary: 'Admin: paginated list of all users' })
  async getAll(@Query('page') page = '0', @Query('size') size = '10') {
    const p = Math.max(0, Number(page) || 0);
    const s = Math.max(1, Number(size) || 10);
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where: { isDeleted: false },
        orderBy: { createdAt: 'desc' },
        skip: p * s,
        take: s,
      }),
      this.prisma.user.count({ where: { isDeleted: false } }),
    ]);

    return ok(
      toPageResponse(
        items.map((u) => this.sanitizeUser(u)),
        total,
        p,
        s,
      ),
    );
  }
}
