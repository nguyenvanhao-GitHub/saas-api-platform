import { Schemas } from '../api';
import { Invoice, Subscription } from './billing';

export type PublicServiceStatus = Schemas['ServiceStatusResponse'];
/** GET /public/status. */
export type PublicStatusData = Schemas['PublicStatusResponse'];

export interface AdminDashboard {
  totalUsers: number;
  totalActiveSubscriptions: number;
  totalApiProducts: number;
  totalRevenue: number;
  totalApiRequestsProcessed: number;
  subscriptionsByPlanType: Record<string, number>;
}

export interface DeveloperDashboard {
  activeApiKeys: number;
  totalRequestsUsed: number;
  requestsThisMinute: number;
  totalSpent: number;
  activeSubscriptions: Subscription[];
  recentInvoices: Invoice[];
}

export interface AuditLog {
  id: string;
  userEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  clientIp: string;
  userAgent: string;
  description: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  content: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'BILLING' | 'SECURITY';
  isRead: boolean;
  readAt?: string;
  createdAt: string;
}

export interface UnreadCount {
  unreadCount: number;
}

export interface UsageAlert {
  id: string;
  userId: string;
  thresholdPercentage: number;
  channel: 'IN_APP' | 'EMAIL' | 'SLACK' | 'DISCORD';
  destination?: string;
  isTriggered: boolean;
  lastTriggeredAt?: string;
  createdAt: string;
}

export type CreateAlertDto = Schemas['CreateUsageAlertDto'];

export interface TimeSeriesPoint {
  /** Start of the hour, ISO 8601 (UTC). */
  bucket: string;
  timeLabel: string;
  totalRequests: number;
  successRequests: number;
  clientErrors: number;
  serverErrors: number;
  avgLatencyMs: number;
}

export interface EndpointUsage {
  endpoint: string;
  method: string;
  callCount: number;
  percentage: number;
  avgLatencyMs: number;
  category: string;
}

export interface AnalyticsOverview {
  totalRequests24h: number;
  successRate: number;
  avgLatencyMs: number;
  rateLimitBlocks: number;
  timeSeries: TimeSeriesPoint[];
  topEndpoints: EndpointUsage[];
}

export interface RequestTrace {
  id: string;
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  serviceName: string;
  endpoint: string;
  httpMethod: string;
  httpStatus: number;
  durationMs: number;
  gatewayLatencyMs: number;
  authLatencyMs: number;
  upstreamLatencyMs: number;
  timestamp: string;
}

export interface SpanDetail {
  spanId: string;
  name: string;
  durationMs: number;
  offsetPercent: number;
  widthPercent: number;
  status: string;
}

export interface TraceWaterfallDto {
  traceId: string;
  endpoint: string;
  httpMethod: string;
  httpStatus: number;
  totalDurationMs: number;
  gatewayLatencyMs: number;
  authLatencyMs: number;
  upstreamLatencyMs: number;
  timestamp: string;
  spans: SpanDetail[];
}
