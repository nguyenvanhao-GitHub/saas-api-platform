import { Body, Controller, Get, HttpCode, HttpStatus, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser, Roles } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { PaginationQueryDto } from '../../../../shared/http/pagination.dto';
import { UsersService } from '../../application/users.service';
import { ChangePasswordDto, UpdateProfileDto } from './dto/user.dto';
import { t } from '../../../../shared/i18n/translate';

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
    return ok(await this.users.updateProfile(user, dto), t('user.profile_updated'));
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change the current password' })
  async changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    await this.users.changePassword(user, dto);
    return ok(null, t('user.password_changed'));
  }

  @Get()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Admin: paginated list of users' })
  async list(@Query() query: PaginationQueryDto) {
    return ok(await this.users.list(query));
  }
}
