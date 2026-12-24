import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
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
import { PaginationQueryDto } from '../../../../shared/http/pagination.dto';
import {
  AlertsService,
  AuditLogService,
  NotificationsService,
} from '../../application/alerts-notifications.service';
import { AnalyticsService } from '../../application/analytics.service';
import { DashboardService } from '../../application/dashboard.service';
import { AnomalyDetectorRules } from '../../telemetry/domain/anomaly-detector.rules';
import { TelemetryMongoService } from '../../telemetry/telemetry-mongo.service';
import {
  CreateUsageAlertDto,
  DetectAnomaliesDto,
  ListAuditLogsQuery,
  ListTracesQuery,
} from './dto/observability.dto';
import {
  AdminDashboardResponse,
  AnalyticsOverviewResponse,
  AuditLogResponse,
  DeveloperDashboardResponse,
  LatencyAnomalyResponse,
  NotificationResponse,
  RequestTraceResponse,
  TelemetrySummaryResponse,
  TraceWaterfallResponse,
  UnreadCountResponse,
  UsageAlertResponse,
} from './dto/observability.responses';
import { t } from '../../../../shared/i18n/translate';

@ApiTags('Analytics')
@ApiBearerAuth()
@RequirePermission('usage:read')
@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly telemetry: TelemetryMongoService,
    private readonly analytics: AnalyticsService,
  ) {}

  @Get('overview')
  @ApiOperation({ summary: 'Traffic overview for the last 24 hours (SQL aggregation)' })
  @ApiOkEnvelope(AnalyticsOverviewResponse)
  async overview(@CurrentUser() user: AuthUser) {
    return ok(await this.analytics.overview(user.orgId));
  }

  @Get('mongo-summary')
  @ApiOperation({ summary: 'Per-endpoint statistics from the MongoDB aggregation pipeline' })
  @ApiOkEnvelope(TelemetrySummaryResponse)
  async mongoSummary(@CurrentUser() user: AuthUser) {
    return ok(await this.telemetry.getAggregationSummary(user.orgId));
  }

  @Post('anomalies/detect')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Flag latency spikes with a Z-score model' })
  @ApiOkEnvelope(LatencyAnomalyResponse)
  detectAnomalies(@Body() dto: DetectAnomaliesDto) {
    return ok(AnomalyDetectorRules.detectLatencySpikes(dto.latenciesMs, dto.zThreshold));
  }
}

@ApiTags('Distributed Tracing')
@ApiBearerAuth()
@RequirePermission('usage:read')
@Controller('traces')
export class TracesController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get()
  @ApiOperation({ summary: 'The 50 latest gateway calls that match' })
  @ApiOkEnvelope(RequestTraceResponse, { isArray: true })
  async recent(@CurrentUser() user: AuthUser, @Query() query: ListTracesQuery) {
    return ok(await this.analytics.recentTraces(user.orgId, query));
  }

  @Get(':traceId/waterfall')
  @ApiOperation({ summary: 'How long each stage of one gateway call took' })
  @ApiOkEnvelope(TraceWaterfallResponse)
  async waterfall(@CurrentUser() user: AuthUser, @Param('traceId') traceId: string) {
    const result = await this.analytics.waterfall(user.orgId, traceId);
    if (!result) throw new NotFoundException(t('obs.trace_not_found', { traceId }));
    return ok(result);
  }
}

@ApiTags('Dashboards')
@ApiBearerAuth()
@Controller('reports')
export class DashboardsController {
  constructor(private readonly dashboards: DashboardService) {}

  @Get('admin/dashboard')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Admin: totals of the whole platform' })
  @ApiOkEnvelope(AdminDashboardResponse)
  async admin() {
    return ok(await this.dashboards.admin());
  }

  @Get('developer/dashboard')
  @ApiOperation({ summary: 'Usage, active plans and latest invoices of the active organization' })
  @ApiOkEnvelope(DeveloperDashboardResponse)
  async developer(@CurrentUser() user: AuthUser) {
    return ok(await this.dashboards.developer(user));
  }
}

@ApiTags('Usage Alerts')
@ApiBearerAuth()
@Controller('alerts')
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @Get()
  @RequirePermission('usage:read')
  @ApiOperation({ summary: 'Usage alerts of the active organization, newest first' })
  @ApiOkEnvelope(UsageAlertResponse, { isArray: true })
  async list(@CurrentUser() user: AuthUser) {
    return ok(await this.alerts.list(user));
  }

  @Post()
  @RequirePermission('alert:write')
  @ApiOperation({ summary: 'Notify me once a month when this share of the included calls is used' })
  @ApiOkEnvelope(UsageAlertResponse, { status: 201 })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateUsageAlertDto) {
    return ok(await this.alerts.create(user, dto), t('obs.alert_created'));
  }

  @Delete(':id')
  @RequirePermission('alert:write')
  @ApiOperation({ summary: 'Delete a usage alert' })
  @ApiOkMessage()
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.alerts.remove(user, id);
    return ok(null, t('obs.alert_deleted'));
  }

  @Post(':id/test')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('alert:write')
  @ApiOperation({ summary: 'Send me a test notification; the alert itself stays armed' })
  @ApiOkMessage()
  async test(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.alerts.sendTest(user, id);
    return ok(null, t('obs.alert_test_sent'));
  }
}

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('me')
  @ApiOperation({ summary: 'My notifications, newest first' })
  @ApiOkEnvelope(NotificationResponse, { isPage: true })
  async mine(@CurrentUser() user: AuthUser, @Query() query: PaginationQueryDto) {
    return ok(await this.notifications.list(user, query));
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'How many of my notifications are unread' })
  @ApiOkEnvelope(UnreadCountResponse)
  async unreadCount(@CurrentUser() user: AuthUser) {
    return ok({ unreadCount: await this.notifications.unreadCount(user) });
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark one notification as read' })
  @ApiOkEnvelope(NotificationResponse)
  async markRead(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return ok(await this.notifications.markRead(user, id));
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mark all my notifications as read' })
  @ApiOkMessage()
  async markAllRead(@CurrentUser() user: AuthUser) {
    await this.notifications.markAllRead(user);
    return ok(null, t('obs.all_read'));
  }
}

@ApiTags('Audit Logs')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly audit: AuditLogService) {}

  @Get()
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Admin: audit trail of the platform, newest first' })
  @ApiOkEnvelope(AuditLogResponse, { isPage: true })
  async list(@Query() query: ListAuditLogsQuery) {
    return ok(await this.audit.list(query));
  }

  @Get('organization')
  @RequirePermission('audit:read')
  @ApiOperation({ summary: 'Audit trail of the active organization, newest first' })
  @ApiOkEnvelope(AuditLogResponse, { isPage: true })
  async organization(@CurrentUser() user: AuthUser, @Query() query: ListAuditLogsQuery) {
    return ok(await this.audit.listOrganization(user, query));
  }
}
