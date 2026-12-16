import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { TeamsService } from '../../application/teams.service';
import { InviteMemberDto, UpdateMemberRoleDto } from './dto/team.dto';

@ApiTags('Teams & Organizations')
@ApiBearerAuth()
@Controller('teams')
export class TeamsController {
  constructor(private readonly teams: TeamsService) {}

  @Get()
  @ApiOperation({ summary: 'Get the current user organization and its members' })
  async getMine(@CurrentUser() user: AuthUser) {
    return ok(await this.teams.getMyOrganization(user));
  }

  @Post('invite')
  @ApiOperation({ summary: 'Invite a member to the organization' })
  async invite(@CurrentUser() user: AuthUser, @Body() dto: InviteMemberDto) {
    return ok(await this.teams.invite(user, dto), 'Đã gửi lời mời thành viên');
  }

  @Patch('members/:memberId/role')
  @ApiOperation({ summary: 'Change a member role' })
  async updateRole(
    @CurrentUser() user: AuthUser,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return ok(await this.teams.updateRole(user, memberId, dto), 'Cập nhật quyền thành công');
  }

  @Delete('members/:memberId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a member from the organization' })
  async remove(@CurrentUser() user: AuthUser, @Param('memberId', ParseUUIDPipe) memberId: string) {
    await this.teams.removeMember(user, memberId);
    return ok(null, 'Đã xóa thành viên khỏi nhóm');
  }
}
