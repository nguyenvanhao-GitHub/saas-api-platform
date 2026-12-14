import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../core/auth/auth-guards';
import { ok } from '../../core/http/api-response';
import { AnomalyDetectorRules } from './domain/anomaly-detector.rules';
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

  @Post('anomalies/detect')
  @ApiOperation({
    summary: 'Detect gateway latency anomalies via Z-score statistical model',
  })
  detectAnomalies(
    @Body() body: { latenciesMs: number[]; zThreshold?: number },
  ) {
    return ok(
      AnomalyDetectorRules.detectLatencySpikes(
        body?.latenciesMs || [],
        body?.zThreshold ?? 2.0,
      ),
    );
  }
}
