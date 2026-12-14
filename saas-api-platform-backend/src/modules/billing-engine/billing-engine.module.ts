import { Module } from '@nestjs/common';
import { BillingEngineController } from './presentation/http/billing-engine.controller';

@Module({
  controllers: [BillingEngineController],
})
export class BillingEngineModule {}
