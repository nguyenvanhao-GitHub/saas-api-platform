import { Module } from '@nestjs/common';
import { ObservabilityModule } from '../observability/observability.module';
import { GatewayAdminService } from './application/gateway-admin.service';
import { GatewayExecutionService } from './application/gateway-execution.service';
import {
  ApiKeysController,
  EndpointPoliciesController,
  FirewallController,
} from './presentation/http/gateway-admin.controllers';
import { GatewayController } from './presentation/http/gateway.controller';

@Module({
  imports: [ObservabilityModule],
  controllers: [
    GatewayController,
    ApiKeysController,
    FirewallController,
    EndpointPoliciesController,
  ],
  providers: [GatewayExecutionService, GatewayAdminService],
})
export class GatewayModule {}
