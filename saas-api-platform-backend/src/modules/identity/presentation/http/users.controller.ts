import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Request } from 'express';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser, Roles } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { PaginationQueryDto } from '../../../../shared/http/pagination.dto';
import { UsersService } from '../../application/users.service';
import { ChangePasswordDto, UpdateProfileDto } from './dto/user.dto';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get the authenticated user profile' })
  async me(@CurrentUser() user: AuthUser) {
    return ok(await this.users.getProfile(user));
  }

  @Put('me')
  @ApiOperation({ summary: 'Update profile name' })
  async updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return ok(await this.users.updateProfile(user, dto), 'Cập nhật hồ sơ thành công');
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change the current password' })
  async changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    await this.users.changePassword(user, dto);
    return ok(null, 'Đổi mật khẩu thành công');
  }

  @Post('regenerate-api-key')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate the primary API key' })
  async rotateApiKey(@CurrentUser() user: AuthUser, @Req() req: Request) {
    return ok(
      await this.users.rotatePrimaryApiKey(user, req.ip ?? 'unknown'),
      'Đã xoay vòng API key mới',
    );
  }

  @Get()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Admin: paginated list of users' })
  async list(@Query() query: PaginationQueryDto) {
    return ok(await this.users.list(query));
  }
}
