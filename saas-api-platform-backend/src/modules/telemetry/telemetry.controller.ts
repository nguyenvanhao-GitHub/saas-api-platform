import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../core/auth/auth-guards';
import { ok } from '../../core/http/api-response';
import { TelemetryMongoService } from './telemetry-mongo.service';

@ApiTags('MongoDB Telemetry Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('analytics')
export class TelemetryAnalyticsController {
  constructor(private readonly telemetry: TelemetryMongoService) {}

  @Get('mongo-summary')
  @ApiOperation({
    summary: 'Aggregated gateway telemetry via MongoDB Aggregation Pipeline',
  })
  async getMongoSummary() {
    return ok(await this.telemetry.getAggregationSummary());
  }
}
