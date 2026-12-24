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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UserRole } from '@prisma/client';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser, RequirePermission, Roles } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { OrganizationSummaryResponse } from './dto/auth.responses';
import {
  AdminOrganizationResponse,
  MyOrganizationResponse,
  TeamMemberResponse,
  TeamResponse,
} from './dto/organization.responses';
import { ApiOkEnvelope, ApiOkMessage } from '../../../../shared/http/openapi';
import { OrganizationsService } from '../../application/organizations.service';
import {
  CreateOrganizationDto,
  InviteMemberDto,
  ListOrganizationsQuery,
  RenameOrganizationDto,
  SetOrganizationStatusDto,
  TransferOwnershipDto,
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
  @ApiOkEnvelope(MyOrganizationResponse, { isArray: true })
  async mine(@CurrentUser() user: AuthUser) {
    return ok(await this.organizations.listMine(user));
  }

  @Post()
  @ApiOperation({ summary: 'Create a new organization owned by the current user' })
  @ApiOkEnvelope(OrganizationSummaryResponse, { status: 201 })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateOrganizationDto) {
    return ok(await this.organizations.create(user, dto), t('org.created'));
  }

  @Patch('current')
  @RequirePermission('org:update')
  @ApiOperation({ summary: 'Rename the active organization; its slug and addresses stay' })
  @ApiOkEnvelope(OrganizationSummaryResponse)
  async rename(@CurrentUser() user: AuthUser, @Body() dto: RenameOrganizationDto) {
    return ok(await this.organizations.rename(user, dto), t('org.renamed'));
  }
}

/** Every organization, for the people who run the platform. */
@ApiTags('Organizations')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/organizations')
export class AdminOrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  @ApiOperation({ summary: 'Admin: organizations with their owner, newest first' })
  @ApiOkEnvelope(AdminOrganizationResponse, { isPage: true })
  async list(@Query() query: ListOrganizationsQuery) {
    return ok(await this.organizations.listAll(query));
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: 'Admin: suspend an organization or let it go on',
    description:
      'The gateway answers 403 ORGANIZATION_SUSPENDED at once. Members can still sign in, ' +
      'pay invoices and open tickets; the owner is told the reason.',
  })
  @ApiOkMessage()
  async setStatus(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetOrganizationStatusDto,
  ) {
    const name = await this.organizations.setSuspended(admin, id, dto);
    return ok(null, t(dto.suspended ? 'org.suspended' : 'org.resumed', { name }));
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
  @ApiOkEnvelope(TeamResponse)
  async current(@CurrentUser() user: AuthUser) {
    return ok(await this.organizations.getCurrent(user));
  }

  @Post('leave')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Leave the active organization; refresh the session afterwards' })
  @ApiOkMessage()
  async leave(@CurrentUser() user: AuthUser) {
    await this.organizations.leave(user);
    return ok(null, t('org.left'));
  }

  @Post('transfer-ownership')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('org:update')
  @ApiOperation({ summary: 'Owner: hand the organization over and become an administrator' })
  @ApiOkMessage()
  async transfer(@CurrentUser() user: AuthUser, @Body() dto: TransferOwnershipDto) {
    await this.organizations.transferOwnership(user, dto.memberId);
    return ok(null, t('org.owner_changed'));
  }

  @Post('invite')
  @RequirePermission('member:manage')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Invite somebody by email, or send the invitation again' })
  @ApiOkEnvelope(TeamMemberResponse, { status: 201 })
  async invite(@CurrentUser() user: AuthUser, @Body() dto: InviteMemberDto) {
    return ok(await this.organizations.invite(user, dto), t('org.invited'));
  }

  @Patch('members/:memberId/role')
  @RequirePermission('member:manage')
  @ApiOperation({ summary: 'Change the role of a member; every session of theirs ends' })
  @ApiOkEnvelope(TeamMemberResponse)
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
  @ApiOperation({ summary: 'Remove a member, or take an invitation back' })
  @ApiOkMessage()
  async remove(@CurrentUser() user: AuthUser, @Param('memberId', ParseUUIDPipe) memberId: string) {
    await this.organizations.removeMember(user, memberId);
    return ok(null, t('org.member_removed'));
  }
}
