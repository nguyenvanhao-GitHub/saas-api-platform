import { Module } from '@nestjs/common';
import {
  AlertsService,
  AuditLogService,
  NotificationsService,
} from './application/alerts-notifications.service';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { AnalyticsService } from './application/analytics.service';
import { DashboardService } from './application/dashboard.service';
import { LogRetention } from './application/log-retention.service';
import { UsageAlertEvaluator } from './application/usage-alert-evaluator';
import {
  AlertsController,
  AnalyticsController,
  AuditLogsController,
  DashboardsController,
  NotificationsController,
  TracesController,
} from './presentation/http/observability.controllers';
import { TelemetryMongoService } from './telemetry/telemetry-mongo.service';

@Module({
  imports: [WebhooksModule],
  controllers: [
    AnalyticsController,
    TracesController,
    DashboardsController,
    AlertsController,
    NotificationsController,
    AuditLogsController,
  ],
  providers: [
    TelemetryMongoService,
    AnalyticsService,
    DashboardService,
    AlertsService,
    NotificationsService,
    AuditLogService,
    UsageAlertEvaluator,
    LogRetention,
  ],
  exports: [TelemetryMongoService],
})
export class ObservabilityModule {}
