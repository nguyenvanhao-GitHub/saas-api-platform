import { Module } from '@nestjs/common';
import { ObservabilityModule } from '../observability/observability.module';
import { ApiKeysService } from './application/api-keys.service';
import { GatewayPoliciesService } from './application/gateway-policies.service';
import { RATE_LIMITER, UPSTREAM_CLIENT } from './application/ports';
import { CIRCUIT_BREAKERS, ProxyService } from './application/proxy.service';
import { UpstreamApisService } from './application/upstream-apis.service';
import { UsageReconciler } from './application/usage-reconciler.service';
import { UsageRecorder } from './application/usage-recorder.service';
import { UsageService } from './application/usage.service';
import { CircuitBreakerRegistry } from './domain/circuit-breaker';
import { GatewayConfigRepository } from './infrastructure/gateway-config.repository';
import { RedisTokenBucketLimiter } from './infrastructure/redis-token-bucket.limiter';
import { UndiciUpstreamClient } from './infrastructure/undici-upstream.client';
import {
  ApiKeysController,
  EndpointPoliciesController,
  FirewallController,
  PlatformFirewallController,
  UpstreamApisController,
  UsageController,
} from './presentation/http/gateway-control.controllers';
import { GatewayProxyController } from './presentation/http/gateway-proxy.controller';

@Module({
  imports: [ObservabilityModule],
  controllers: [
    GatewayProxyController,
    UpstreamApisController,
    ApiKeysController,
    FirewallController,
    PlatformFirewallController,
    EndpointPoliciesController,
    UsageController,
  ],
  providers: [
    ProxyService,
    UsageRecorder,
    UsageReconciler,
    UpstreamApisService,
    ApiKeysService,
    GatewayPoliciesService,
    UsageService,
    GatewayConfigRepository,
    { provide: RATE_LIMITER, useClass: RedisTokenBucketLimiter },
    { provide: UPSTREAM_CLIENT, useClass: UndiciUpstreamClient },
    {
      provide: CIRCUIT_BREAKERS,
      useFactory: () => new CircuitBreakerRegistry({ failureThreshold: 5, openMs: 30_000 }),
    },
  ],
})
export class GatewayModule {}
