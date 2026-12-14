import { Global, Module } from '@nestjs/common';
import { TelemetryAnalyticsController } from './telemetry.controller';
import { TelemetryMongoService } from './telemetry-mongo.service';

@Global()
@Module({
  controllers: [TelemetryAnalyticsController],
  providers: [TelemetryMongoService],
  exports: [TelemetryMongoService],
})
export class TelemetryModule {}
