import { ApiProperty } from '@nestjs/swagger';
import { PlanType } from '../../../../billing/domain/pricing.rules';
import {
  INVOICE_STATUSES,
  PLAN_TYPES,
} from '../../../../billing/presentation/http/dto/billing.dto';
import { LatencyAnomalyResult } from '../../../telemetry/domain/anomaly-detector.rules';

/** Gateway traffic of one hour. */
export class TrafficHourResponse {
  @ApiProperty({ format: 'date-time', description: 'Start of the hour' })
  bucket!: string;

  @ApiProperty({ example: '08:00', description: 'Start of the hour in UTC' })
  timeLabel!: string;

  @ApiProperty({ example: 120 })
  totalRequests!: number;

  @ApiProperty({ example: 113, description: 'Answered with a status below 400' })
  successRequests!: number;

  @ApiProperty({ example: 6, description: 'Answered with 400 to 499' })
  clientErrors!: number;

  @ApiProperty({ example: 1, description: 'Answered with 500 or more' })
  serverErrors!: number;

  @ApiProperty({ example: 42 })
  avgLatencyMs!: number;
}

export class EndpointTrafficResponse {
  @ApiProperty({ example: '/fx/rates' })
  endpoint!: string;

  @ApiProperty({ example: 'GET' })
  method!: string;

  @ApiProperty({ example: 870 })
  callCount!: number;

  @ApiProperty({ example: 69.6, description: 'Share of all calls, in percent' })
  percentage!: number;

  @ApiProperty({ example: 42 })
  avgLatencyMs!: number;

  @ApiProperty({ example: 'FX', description: 'First part of the path, in capitals' })
  category!: string;
}

export class AnalyticsOverviewResponse {
  @ApiProperty({ example: 1250 })
  totalRequests24h!: number;

  @ApiProperty({ example: 98.4, description: 'Calls with a status below 400, in percent' })
  successRate!: number;

  @ApiProperty({ example: 42 })
  avgLatencyMs!: number;

  @ApiProperty({ example: 3, description: 'Calls answered with 429' })
  rateLimitBlocks!: number;

  @ApiProperty({ type: [TrafficHourResponse], description: 'Every hour, also without calls' })
  timeSeries!: TrafficHourResponse[];

  @ApiProperty({ type: [EndpointTrafficResponse], description: 'The five with the most calls' })
  topEndpoints!: EndpointTrafficResponse[];
}

export class EndpointTelemetryResponse {
  @ApiProperty({ example: '/fx/rates' })
  endpoint!: string;

  @ApiProperty({ example: 870 })
  totalCalls!: number;

  @ApiProperty({ example: 42 })
  avgLatencyMs!: number;

  @ApiProperty({ example: 12, description: 'Answered with 400 or more' })
  errorCount!: number;
}

export class StatusCountResponse {
  @ApiProperty({ example: 200 })
  statusCode!: number;

  @ApiProperty({ example: 858 })
  count!: number;
}

export class TelemetrySummaryResponse {
  @ApiProperty({
    enum: ['mongodb', 'memory-fallback'],
    description: 'Without MongoDB only the latest calls this process has seen are counted',
  })
  storage!: 'mongodb' | 'memory-fallback';

  @ApiProperty({ type: [EndpointTelemetryResponse], description: 'The ten with the most calls' })
  byEndpoint!: EndpointTelemetryResponse[];

  @ApiProperty({ type: [StatusCountResponse] })
  byStatus!: StatusCountResponse[];
}

export class LatencySpikeResponse {
  @ApiProperty({ example: 5, description: 'Position in the list that was sent, from 0' })
  index!: number;

  @ApiProperty({ example: 480 })
  latencyMs!: number;

  @ApiProperty({ example: 2.24, description: 'Distance from the mean in standard deviations' })
  zScore!: number;

  @ApiProperty({ enum: ['WARNING', 'CRITICAL'], description: 'CRITICAL from a score of 3' })
  severity!: 'WARNING' | 'CRITICAL';
}

export class LatencyAnomalyResponse implements LatencyAnomalyResult {
  @ApiProperty({ example: 6, description: 'Values that were sent' })
  count!: number;

  @ApiProperty({ example: 97 })
  meanMs!: number;

  @ApiProperty({ example: 171.29 })
  stdDevMs!: number;

  @ApiProperty({ example: 1 })
  anomalyCount!: number;

  @ApiProperty({ type: [LatencySpikeResponse] })
  anomalies!: LatencySpikeResponse[];
}

/** What the list of calls and the waterfall of one call have in common. */
class GatewayCallFields {
  @ApiProperty({
    example: 'req_5f0c1b7e9a3d4c2f8e6b0a1d2c3e4f50',
    description: 'The X-Request-Id of the answer',
  })
  traceId!: string;

  @ApiProperty({ example: '/fx/rates' })
  endpoint!: string;

  @ApiProperty({ example: 'GET' })
  httpMethod!: string;

  @ApiProperty({ example: 200 })
  httpStatus!: number;

  @ApiProperty({ example: 10, description: 'Routing, IP firewall and API key' })
  authLatencyMs!: number;

  @ApiProperty({ example: 15, description: 'Rate limit, cache and circuit breaker' })
  gatewayLatencyMs!: number;

  @ApiProperty({ example: 75, description: '0 when the upstream was not called' })
  upstreamLatencyMs!: number;

  @ApiProperty({ format: 'date-time' })
  timestamp!: string;
}

/** One call to the gateway, as listed. */
export class RequestTraceResponse extends GatewayCallFields {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: '3f2a9c1d-5b7e-4a' })
  spanId!: string;

  @ApiProperty({ type: String, nullable: true })
  parentSpanId!: string | null;

  @ApiProperty({ example: 'gateway' })
  serviceName!: string;

  @ApiProperty({ example: 100, description: 'Time of the whole call' })
  durationMs!: number;
}

/** One stage of a call. */
export class TraceSpanResponse {
  @ApiProperty({ example: '3f2a9c1d-5b7e-4a-upstream' })
  spanId!: string;

  @ApiProperty({ example: 'Upstream', description: 'In the language of the request' })
  name!: string;

  @ApiProperty({ example: 75 })
  durationMs!: number;

  @ApiProperty({ example: 25, description: 'Where the bar starts, in percent of the whole call' })
  offsetPercent!: number;

  @ApiProperty({ example: 75, description: 'Length of the bar, at least 1 so that it is seen' })
  widthPercent!: number;

  @ApiProperty({ enum: ['OK', 'ERROR'], description: 'ERROR for the stage where the call failed' })
  status!: 'OK' | 'ERROR';
}

export class TraceWaterfallResponse extends GatewayCallFields {
  @ApiProperty({ example: 100, description: 'Time of the whole call, at least 1' })
  totalDurationMs!: number;

  @ApiProperty({ type: [TraceSpanResponse], description: 'In the order the stages run' })
  spans!: TraceSpanResponse[];
}

export class AdminDashboardResponse {
  @ApiProperty({ example: 120 })
  totalUsers!: number;

  @ApiProperty({ example: 50 })
  totalActiveSubscriptions!: number;

  @ApiProperty({ example: 4 })
  totalApiProducts!: number;

  @ApiProperty({ example: 4840.5, description: 'All paid invoices in USD, VAT included' })
  totalRevenue!: number;

  @ApiProperty({ example: 1500000, description: 'Gateway calls of the last 30 days' })
  totalApiRequestsProcessed!: number;

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'integer' },
    example: { FIXED: 12, METERED: 30, TIERED: 8 },
    description: 'Active plans per plan type; the three types are always there',
  })
  subscriptionsByPlanType!: Record<string, number>;
}

export class DashboardPlanResponse {
  @ApiProperty({ example: 'GROWTH' })
  code!: string;

  @ApiProperty({ example: 'Growth' })
  name!: string;
}

/** An active plan of the organization, with the terms agreed at purchase. */
export class DashboardSubscriptionResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: PLAN_TYPES })
  planType!: PlanType;

  @ApiProperty({ example: 49, description: 'Monthly price agreed at purchase, in USD' })
  basePrice!: number;

  @ApiProperty({ example: 600 })
  rateLimitPerMinute!: number;

  @ApiProperty({ type: String, nullable: true, example: 'WELCOME50' })
  couponCode!: string | null;

  @ApiProperty({ enum: ['PERCENTAGE', 'FIXED_AMOUNT', null], nullable: true, type: String })
  couponDiscountType!: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;

  @ApiProperty({ type: Number, nullable: true, example: 50 })
  couponDiscountValue!: number | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: DashboardPlanResponse })
  product!: DashboardPlanResponse;
}

export class DashboardInvoiceResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'INV-2026-1234567890' })
  invoiceNumber!: string;

  @ApiProperty({ example: 96.8, description: 'USD, VAT included' })
  amount!: number;

  @ApiProperty({ enum: INVOICE_STATUSES })
  status!: (typeof INVOICE_STATUSES)[number];

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  periodStart!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class DeveloperDashboardResponse {
  @ApiProperty({ example: 3 })
  activeApiKeys!: number;

  @ApiProperty({ example: 15000, description: 'Gateway calls of the last 30 days' })
  totalRequestsUsed!: number;

  @ApiProperty({ example: 4, description: 'Gateway calls of the last 60 seconds' })
  requestsThisMinute!: number;

  @ApiProperty({ example: 193.6, description: 'All paid invoices in USD, VAT included' })
  totalSpent!: number;

  @ApiProperty({ type: [DashboardSubscriptionResponse] })
  activeSubscriptions!: DashboardSubscriptionResponse[];

  @ApiProperty({ type: [DashboardInvoiceResponse], description: 'The ten latest' })
  recentInvoices!: DashboardInvoiceResponse[];
}

/** Notifies one member when the organization has used a share of its included calls. */
export class UsageAlertResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid', description: 'Member who is notified' })
  userId!: string;

  @ApiProperty({ example: 80, description: 'Share of the included calls, in percent' })
  thresholdPercentage!: number;

  @ApiProperty({
    example: 'IN_APP',
    description: 'Always IN_APP for new alerts; an old one can still name another channel',
  })
  channel!: string;

  @ApiProperty({ type: String, nullable: true, example: 'ops@example.com' })
  destination!: string | null;

  @ApiProperty({ description: 'It has notified the member this month' })
  isTriggered!: boolean;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  lastTriggeredAt!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class NotificationResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Subscribed to a plan', description: 'In the language of the request' })
  title!: string;

  @ApiProperty({ example: 'Your organization is now on the Pro plan.' })
  content!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'subscribed',
    description: 'Stable name of the text, for clients with texts of their own',
  })
  messageKey!: string | null;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    example: { product: 'Pro' },
    description: 'The values in the text',
  })
  params!: Record<string, unknown> | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '/marketplace',
    description: 'Console page it is about',
  })
  page!: string | null;

  @ApiProperty({ enum: ['INFO', 'SUCCESS', 'WARNING', 'BILLING'] })
  type!: 'INFO' | 'SUCCESS' | 'WARNING' | 'BILLING';

  @ApiProperty()
  isRead!: boolean;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  readAt!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}

export class UnreadCountResponse {
  @ApiProperty({ example: 2 })
  unreadCount!: number;
}

/** One entry of the audit trail. */
export class AuditLogResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  organizationId!: string | null;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'Null without a user, and for platform staff in the trail of an organization',
  })
  userId!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'dev@acme.test' })
  userEmail!: string | null;

  @ApiProperty({
    example: 'API_KEY_CREATED',
    description: 'A value of the `action` filter; an old entry can have one that is not used now',
  })
  action!: string;

  @ApiProperty({ example: 'API_KEY' })
  resourceType!: string;

  @ApiProperty({ type: String, nullable: true })
  resourceId!: string | null;

  @ApiProperty({ type: String, nullable: true, example: 'Production backend' })
  description!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '203.0.113.7' })
  clientIp!: string | null;

  @ApiProperty({ type: String, nullable: true })
  userAgent!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: string;
}
