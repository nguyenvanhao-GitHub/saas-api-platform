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
import { UserRole } from '@prisma/client';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser, RequirePermission, Roles } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { ApiOkEnvelope, ApiOkMessage } from '../../../../shared/http/openapi';
import { ApiKeysService } from '../../application/api-keys.service';
import { GatewayPoliciesService } from '../../application/gateway-policies.service';
import { UpstreamApisService } from '../../application/upstream-apis.service';
import { UsageService } from '../../application/usage.service';
import { previewMask } from '../../domain/mask-response';
import {
  CreateApiKeyDto,
  CreateEndpointPolicyDto,
  CreateFirewallRuleDto,
  CreateUpstreamApiDto,
  ListPoliciesQuery,
  MaskPreviewDto,
  UpdateApiKeyDto,
  UpdateUpstreamApiDto,
} from './dto/gateway.dto';
import {
  ApiKeyResponse,
  CreatedApiKeyResponse,
  EndpointPolicyListItemResponse,
  EndpointPolicyResponse,
  FirewallRuleResponse,
  MaskPreviewResponse,
  UpstreamApiListItemResponse,
  UpstreamApiResponse,
  UsageSummaryResponse,
} from './dto/gateway.responses';
import { t } from '../../../../shared/i18n/translate';

@ApiTags('Gateway: upstream APIs')
@ApiBearerAuth()
@Controller('upstream-apis')
export class UpstreamApisController {
  constructor(private readonly apis: UpstreamApisService) {}

  @Get()
  @RequirePermission('upstream:read')
  @ApiOperation({ summary: 'APIs of the active organization, oldest first' })
  @ApiOkEnvelope(UpstreamApiListItemResponse, { isArray: true })
  async list(@CurrentUser() user: AuthUser) {
    return ok(await this.apis.list(user));
  }

  @Get(':id')
  @RequirePermission('upstream:read')
  @ApiOperation({ summary: 'One API of the active organization' })
  @ApiOkEnvelope(UpstreamApiResponse)
  async get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.apis.get(user, id));
  }

  @Post()
  @RequirePermission('upstream:write')
  @ApiOperation({ summary: 'Register an upstream API. Private / internal addresses are refused.' })
  @ApiOkEnvelope(UpstreamApiResponse, { status: 201 })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateUpstreamApiDto) {
    return ok(await this.apis.create(user, dto), t('gateway.api_created'));
  }

  @Patch(':id')
  @RequirePermission('upstream:write')
  @ApiOperation({ summary: 'Change or pause an API. Keys limited to it follow a new slug.' })
  @ApiOkEnvelope(UpstreamApiResponse)
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUpstreamApiDto,
  ) {
    return ok(await this.apis.update(user, id, dto), t('gateway.api_updated'));
  }

  @Delete(':id')
  @RequirePermission('upstream:write')
  @ApiOperation({ summary: 'Take an API off the gateway at once. Its slug can be used again.' })
  @ApiOkMessage()
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.apis.remove(user, id);
    return ok(null, t('gateway.api_deleted'));
  }
}

@ApiTags('Gateway: API keys')
@ApiBearerAuth()
@Controller('api-keys')
export class ApiKeysController {
  constructor(private readonly keys: ApiKeysService) {}

  @Get()
  @RequirePermission('apikey:read')
  @ApiOperation({ summary: 'Keys of the active organization, newest first' })
  @ApiOkEnvelope(ApiKeyResponse, { isArray: true })
  async list(@CurrentUser() user: AuthUser) {
    return ok(await this.keys.list(user));
  }

  @Post()
  @RequirePermission('apikey:write')
  @ApiOperation({ summary: 'Create a key. The full key is returned once and never stored.' })
  @ApiOkEnvelope(CreatedApiKeyResponse, { status: 201 })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateApiKeyDto) {
    return ok(await this.keys.create(user, dto), t('gateway.key_created'));
  }

  @Patch(':id')
  @RequirePermission('apikey:write')
  @ApiOperation({
    summary: 'Change the name, scope, limits or expiry of a key. It stays the same.',
  })
  @ApiOkEnvelope(ApiKeyResponse)
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateApiKeyDto,
  ) {
    return ok(await this.keys.update(user, id, dto), t('gateway.key_updated'));
  }

  @Patch(':id/toggle')
  @RequirePermission('apikey:write')
  @ApiOperation({ summary: 'Pause a key, or switch it on again' })
  @ApiOkEnvelope(ApiKeyResponse)
  async toggle(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.keys.toggle(user, id));
  }

  @Delete(':id')
  @RequirePermission('apikey:write')
  @ApiOperation({ summary: 'Revoke a key for good. It stops working at once.' })
  @ApiOkMessage()
  async revoke(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.keys.revoke(user, id);
    return ok(null, t('gateway.key_revoked'));
  }
}

@ApiTags('Gateway: firewall')
@ApiBearerAuth()
@Controller('firewall')
export class FirewallController {
  constructor(private readonly policies: GatewayPoliciesService) {}

  @Get()
  @RequirePermission('firewall:read')
  @ApiOperation({ summary: 'IP rules of the active organization, newest first' })
  @ApiOkEnvelope(FirewallRuleResponse, { isArray: true })
  async list(@CurrentUser() user: AuthUser) {
    return ok(await this.policies.listFirewallRules({ organizationId: user.orgId }));
  }

  @Post()
  @RequirePermission('firewall:write')
  @ApiOperation({ summary: 'Refuse an address or range, or let only the listed ones in' })
  @ApiOkEnvelope(FirewallRuleResponse, { status: 201 })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateFirewallRuleDto) {
    return ok(
      await this.policies.createFirewallRule(user, { organizationId: user.orgId }, dto),
      t('gateway.firewall_created'),
    );
  }

  @Patch(':id/toggle')
  @RequirePermission('firewall:write')
  @ApiOperation({ summary: 'Pause an IP rule, or switch it on again' })
  @ApiOkEnvelope(FirewallRuleResponse)
  async toggle(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.policies.toggleFirewallRule(user, { organizationId: user.orgId }, id));
  }

  @Delete(':id')
  @RequirePermission('firewall:write')
  @ApiOperation({ summary: 'Delete an IP rule' })
  @ApiOkMessage()
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.policies.deleteFirewallRule(user, { organizationId: user.orgId }, id);
    return ok(null, t('gateway.firewall_deleted'));
  }
}

/** Rules that apply to every organization. Platform admins only. */
@ApiTags('Platform admin')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('platform/firewall')
export class PlatformFirewallController {
  private readonly scope = { organizationId: null };

  constructor(private readonly policies: GatewayPoliciesService) {}

  @Get()
  @ApiOperation({ summary: 'Admin: IP rules that apply to every organization, newest first' })
  @ApiOkEnvelope(FirewallRuleResponse, { isArray: true })
  async list() {
    return ok(await this.policies.listFirewallRules(this.scope));
  }

  @Post()
  @ApiOperation({ summary: 'Admin: add an IP rule for every organization' })
  @ApiOkEnvelope(FirewallRuleResponse, { status: 201 })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateFirewallRuleDto) {
    return ok(
      await this.policies.createFirewallRule(user, this.scope, dto),
      t('gateway.firewall_platform_created'),
    );
  }

  @Patch(':id/toggle')
  @ApiOperation({ summary: 'Admin: pause a platform IP rule, or switch it on again' })
  @ApiOkEnvelope(FirewallRuleResponse)
  async toggle(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.policies.toggleFirewallRule(user, this.scope, id));
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Admin: delete a platform IP rule' })
  @ApiOkMessage()
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.policies.deleteFirewallRule(user, this.scope, id);
    return ok(null, t('gateway.firewall_deleted'));
  }
}

@ApiTags('Gateway: endpoint policies')
@ApiBearerAuth()
@Controller('endpoint-policies')
export class EndpointPoliciesController {
  constructor(private readonly policies: GatewayPoliciesService) {}

  @Get()
  @RequirePermission('upstream:read')
  @ApiOperation({ summary: 'Masking policies of the active organization, newest first' })
  @ApiOkEnvelope(EndpointPolicyListItemResponse, { isArray: true })
  async list(@CurrentUser() user: AuthUser, @Query() query: ListPoliciesQuery) {
    return ok(await this.policies.listPolicies(user, query.upstreamApiId));
  }

  @Post()
  @RequirePermission('upstream:write')
  @ApiOperation({ summary: 'Mask personal data (email, phone, card numbers) on matching paths' })
  @ApiOkEnvelope(EndpointPolicyResponse, { status: 201 })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateEndpointPolicyDto) {
    return ok(await this.policies.createPolicy(user, dto));
  }

  @Patch(':id/toggle')
  @RequirePermission('upstream:write')
  @ApiOperation({ summary: 'Pause a masking policy, or switch it on again' })
  @ApiOkEnvelope(EndpointPolicyResponse)
  async toggle(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.policies.togglePolicy(user, id));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermission('upstream:write')
  @ApiOperation({ summary: 'Delete a masking policy' })
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.policies.deletePolicy(user, id);
  }

  @Post('mask-preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Preview the PII masking applied by a policy' })
  @ApiOkEnvelope(MaskPreviewResponse)
  maskPreview(@Body() dto: MaskPreviewDto) {
    return ok({ raw: dto.payload, masked: previewMask(dto.payload) });
  }
}

@ApiTags('Gateway: usage')
@ApiBearerAuth()
@Controller('usage')
export class UsageController {
  constructor(private readonly usage: UsageService) {}

  @Get('summary')
  @RequirePermission('usage:read')
  @ApiOperation({ summary: 'Traffic of the active organization over the last 24 hours' })
  @ApiOkEnvelope(UsageSummaryResponse)
  async summary(@CurrentUser() user: AuthUser) {
    return ok(await this.usage.summary(user));
  }
}
