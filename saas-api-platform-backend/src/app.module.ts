import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CommonModule } from './common/common.module';
import { RequestContextMiddleware } from './common/context/request-context.middleware';
import { GatewayEventsModule } from './core/events/gateway-events.module';
import { PrismaModule } from './core/prisma/prisma.module';
import { WebhookQueueModule } from './core/queue/webhook-queue.module';
import { RedisModule } from './core/redis/redis.module';
import { BillingEngineModule } from './modules/billing-engine/billing-engine.module';
import { SupportTicketsModule } from './modules/support-tickets/support-tickets.module';
import { TelemetryModule } from './modules/telemetry/telemetry.module';
import {
  AlertsController,
  TeamsController,
} from './modules/alerts/alerts-teams.controller';
import { AuditLogsController } from './modules/audit/audit.controller';
import { AuthModule } from './modules/auth/auth.module';
import { CouponsController } from './modules/coupons/coupons.controller';
import {
  ComplianceController,
  EndpointPolicyController,
  SdkGeneratorController,
  SlaProbeController,
  TraceController,
  TrafficReplayController,
} from './modules/enterprise/enterprise.controller';
import {
  AiCopilotController,
  FirewallController,
  StorageController,
} from './modules/firewall/firewall-ai-storage.controller';
import { GatewayController } from './modules/gateway/gateway.controller';
import { GatewayService } from './modules/gateway/gateway.service';
import { HealthController } from './modules/health/health.controller';
import { InvoicesController } from './modules/invoices/invoices.controller';
import { MockApisController } from './modules/mock-apis/mock-apis.controller';
import { NotificationsController } from './modules/notifications/notifications.controller';
import { PaymentsController } from './modules/payments/payments.controller';
import { ProductsController } from './modules/products/products.controller';
import { ReportsController } from './modules/reports/reports.controller';
import { SubscriptionsController } from './modules/subscriptions/subscriptions.controller';
import { UsersController } from './modules/users/users.controller';
import { WebhooksController } from './modules/webhooks/webhooks.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    CommonModule,
    PrismaModule,
    RedisModule,
    WebhookQueueModule,
    TelemetryModule,
    GatewayEventsModule,
    AuthModule,
    SupportTicketsModule,
    BillingEngineModule,
  ],
  controllers: [
    HealthController,
    UsersController,
    ProductsController,
    SubscriptionsController,
    InvoicesController,
    PaymentsController,
    CouponsController,
    NotificationsController,
    AuditLogsController,
    GatewayController,
    WebhooksController,
    ReportsController,
    AlertsController,
    TeamsController,
    MockApisController,
    FirewallController,
    AiCopilotController,
    StorageController,
    EndpointPolicyController,
    TraceController,
    TrafficReplayController,
    SlaProbeController,
    SdkGeneratorController,
    ComplianceController,
  ],
  providers: [
    GatewayService,
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
