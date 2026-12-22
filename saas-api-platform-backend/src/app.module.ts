import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { validateEnv } from './config/env.validation';
import { BillingModule } from './modules/billing/billing.module';
import { GatewayModule } from './modules/gateway/gateway.module';
import { HealthModule } from './modules/health/health.module';
import { IdentityModule } from './modules/identity/identity.module';
import { ObservabilityModule } from './modules/observability/observability.module';
import { SupportModule } from './modules/support/support.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { JwtAuthGuard, PermissionsGuard, RolesGuard } from './shared/auth/guards';
import { RequestContextMiddleware } from './shared/http/request-context.middleware';
import { SharedModule } from './shared/shared.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath:
        process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'test'
          ? ['.env']
          : ['.env.gmail.local', '.env'],
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [{ ttl: 60_000, limit: 300 }],
        // Login/register limits would make the e2e suite flaky; they stay on everywhere else.
        skipIf: () => config.get('THROTTLE_ENABLED') === 'false',
      }),
    }),
    ScheduleModule.forRoot(),
    SharedModule,
    IdentityModule,
    GatewayModule,
    ObservabilityModule,
    BillingModule,
    SupportModule,
    WebhooksModule,
    HealthModule,
  ],
  providers: [
    // Order matters: authenticate first, then authorise, then rate-limit.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestContextMiddleware).forRoutes('*');
  }
}
