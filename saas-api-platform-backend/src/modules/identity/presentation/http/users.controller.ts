import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, UserStatus } from '@prisma/client';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser, Roles } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { UsersService } from '../../application/users.service';
import {
  ChangePasswordDto,
  ListUsersQuery,
  SetUserStatusDto,
  UpdateProfileDto,
} from './dto/user.dto';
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
  @ApiOperation({ summary: 'Admin: paginated list of users, optionally filtered' })
  async list(@Query() query: ListUsersQuery) {
    return ok(await this.users.list(query));
  }

  @Patch(':id/status')
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: 'Admin: lock or unlock an account',
    description:
      'Locking ends every session of the user. API keys belong to the organization and keep working. Administrators cannot be locked.',
  })
  async setStatus(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetUserStatusDto,
  ) {
    const user = await this.users.setStatus(admin, id, dto.status);
    const locked = user.status === UserStatus.LOCKED;
    return ok(user, t(locked ? 'user.locked' : 'user.unlocked', { email: user.email }));
  }
}
