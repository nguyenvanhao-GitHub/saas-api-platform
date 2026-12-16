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
import { UserRole } from '@prisma/client';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser, Roles } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { maskPiiData } from '../../../../shared/utils/crypto.util';
import { GatewayAdminService } from '../../application/gateway-admin.service';
import {
  CreateApiKeyDto,
  CreateEndpointPolicyDto,
  CreateFirewallRuleDto,
  MaskPreviewDto,
} from './dto/gateway.dto';

@ApiTags('API Keys')
@ApiBearerAuth()
@Controller('api-keys')
export class ApiKeysController {
  constructor(private readonly admin: GatewayAdminService) {}

  @Get()
  @ApiOperation({ summary: 'List API keys of the current user (masked)' })
  async list(@CurrentUser() user: AuthUser) {
    return ok(await this.admin.listKeys(user));
  }

  @Post()
  @ApiOperation({ summary: 'Create an API key. The full key is only returned once.' })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateApiKeyDto) {
    return ok(await this.admin.createKey(user, dto), 'Tạo API key thành công');
  }

  @Patch(':id/toggle')
  @ApiOperation({ summary: 'Pause or resume an API key' })
  async toggle(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.admin.toggleKey(user, id));
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Revoke an API key' })
  async revoke(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.admin.revokeKey(user, id);
    return ok(null, 'Đã thu hồi API key');
  }
}

@ApiTags('IP Firewall')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('firewall')
export class FirewallController {
  constructor(private readonly admin: GatewayAdminService) {}

  @Get()
  async list() {
    return ok(await this.admin.listFirewallRules());
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateFirewallRuleDto) {
    return ok(await this.admin.createFirewallRule(user, dto), 'Thêm quy tắc tường lửa thành công');
  }

  @Patch(':id/toggle')
  async toggle(@Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.admin.toggleFirewallRule(id));
  }

  @Delete(':id')
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.admin.deleteFirewallRule(id);
    return ok(null, 'Đã xóa quy tắc tường lửa');
  }
}

@ApiTags('Endpoint Policies')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('endpoint-policies')
export class EndpointPoliciesController {
  constructor(private readonly admin: GatewayAdminService) {}

  @Get()
  async list() {
    return ok(await this.admin.listPolicies());
  }

  @Post()
  async create(@Body() dto: CreateEndpointPolicyDto) {
    return ok(await this.admin.createPolicy(dto));
  }

  @Patch(':id/toggle')
  async toggle(@Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.admin.togglePolicy(id));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.admin.deletePolicy(id);
  }

  @Post('mask-preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Preview how PII masking transforms a payload' })
  maskPreview(@Body() dto: MaskPreviewDto) {
    return ok({ raw: dto.payload, masked: maskPiiData(dto.payload) });
  }
}
