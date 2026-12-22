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
import { CurrentUser, RequirePermission } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { OrganizationSummaryResponse } from './dto/auth.responses';
import { ApiOkEnvelope } from '../../../../shared/http/openapi';
import { OrganizationsService } from '../../application/organizations.service';
import {
  CreateOrganizationDto,
  InviteMemberDto,
  UpdateMemberRoleDto,
} from './dto/organization.dto';
import { t } from '../../../../shared/i18n/translate';

@ApiTags('Organizations')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  @ApiOperation({ summary: 'Organizations the current user belongs to' })
  @ApiOkEnvelope(OrganizationSummaryResponse, { isArray: true })
  async mine(@CurrentUser() user: AuthUser) {
    return ok(await this.organizations.listMine(user));
  }

  @Post()
  @ApiOperation({ summary: 'Create a new organization owned by the current user' })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrganizationDto) {
    return ok(await this.organizations.create(user, dto), t('org.created'));
  }
}

/** Members of the active organization. */
@ApiTags('Organizations')
@ApiBearerAuth()
@Controller('teams')
export class TeamsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  @RequirePermission('member:read')
  @ApiOperation({ summary: 'Active organization and its members' })
  async current(@CurrentUser() user: AuthUser) {
    return ok(await this.organizations.getCurrent(user));
  }

  @Post('invite')
  @RequirePermission('member:manage')
  async invite(@CurrentUser() user: AuthUser, @Body() dto: InviteMemberDto) {
    return ok(await this.organizations.invite(user, dto), t('org.invited'));
  }

  @Patch('members/:memberId/role')
  @RequirePermission('member:manage')
  async updateRole(
    @CurrentUser() user: AuthUser,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return ok(await this.organizations.updateRole(user, memberId, dto), t('org.role_updated'));
  }

  @Delete('members/:memberId')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('member:manage')
  async remove(@CurrentUser() user: AuthUser, @Param('memberId', ParseUUIDPipe) memberId: string) {
    await this.organizations.removeMember(user, memberId);
    return ok(null, t('org.member_removed'));
  }
}
