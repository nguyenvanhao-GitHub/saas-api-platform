import { ApiProperty } from '@nestjs/swagger';

export const COMPONENT_STATUSES = ['OPERATIONAL', 'DEGRADED', 'DOWN'] as const;
export type ComponentStatus = (typeof COMPONENT_STATUSES)[number];

export const OVERALL_STATUSES = [
  'ALL_SYSTEMS_OPERATIONAL',
  'DEGRADED_PERFORMANCE',
  'MAJOR_OUTAGE',
] as const;
export type OverallStatus = (typeof OVERALL_STATUSES)[number];

export class ServiceStatusResponse {
  @ApiProperty({ example: 'PostgreSQL' })
  name!: string;

  @ApiProperty({ example: 'DATABASE', enum: ['DATABASE', 'CACHE', 'TELEMETRY', 'GATEWAY'] })
  category!: string;

  @ApiProperty({ enum: COMPONENT_STATUSES })
  status!: ComponentStatus;

  @ApiProperty({ example: 3, description: 'Time the health check took' })
  latencyMs!: number;
}

export class LivenessResponse {
  @ApiProperty({ enum: ['UP'] })
  status!: 'UP';
}

/** The same with status 200 and 503. */
export class ReadinessResponse {
  @ApiProperty({ enum: ['UP', 'DOWN'] })
  status!: 'UP' | 'DOWN';

  @ApiProperty({ example: 86400, description: 'Seconds since the API process started' })
  uptimeSeconds!: number;

  @ApiProperty({ type: [ServiceStatusResponse] })
  components!: ServiceStatusResponse[];
}

export class PublicStatusResponse {
  @ApiProperty({ enum: OVERALL_STATUSES })
  overallStatus!: OverallStatus;

  @ApiProperty({ example: 86400, description: 'Seconds since the API process started' })
  uptimeSeconds!: number;

  @ApiProperty({ example: '24h 0m since last restart' })
  overallUptime!: string;

  @ApiProperty({ example: 3 })
  avgLatencyMs!: number;

  @ApiProperty({ example: 4 })
  servicesCount!: number;

  @ApiProperty({ type: [ServiceStatusResponse] })
  services!: ServiceStatusResponse[];

  @ApiProperty({ format: 'date-time' })
  lastUpdated!: string;
}
