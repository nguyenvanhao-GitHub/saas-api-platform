import { Global, Module } from '@nestjs/common';
import { GatewayEventsGateway } from './gateway-events.gateway';

@Global()
@Module({
  providers: [GatewayEventsGateway],
  exports: [GatewayEventsGateway],
})
export class GatewayEventsModule {}
