// Core TypeScript Models matching NestJS Backend API

export interface ApiResponse<T> {
  code: number;
  message: string;
  timestamp: string;
  path?: string;
  correlationId?: string;
  data: T;
  errors?: Record<string, string>;
}

export interface PageResponse<T> {
  content: T[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  isFirst: boolean;
  isLast: boolean;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'LOCKED';
  createdAt: string;
  updatedAt: string;
}

export type MemberRole = 'OWNER' | 'ADMIN' | 'DEVELOPER' | 'SUPPORT' | 'VIEWER';

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  role: MemberRole;
  current?: boolean;
}

/** Response of login / register / refresh / switch-organization. */
export interface AuthSession {
  accessToken: string;
  expiresIn: number;
  userId: string;
  email: string;
  fullName: string;
  role: 'USER' | 'ADMIN';
  organization: OrganizationSummary;
  permissions: string[];
}

export interface Product {
  id: string;
  code: string;
  name: string;
  description: string;
  basePrice: number;
  planType: 'FIXED' | 'METERED';
  rateLimitPerMinute: number;
  createdAt: string;
}

export interface Subscription {
  id: string;
  user: User;
  product: Product;
  status: 'ACTIVE' | 'CANCELLED';
  totalRequestsUsed: number;
  createdAt: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  user: User;
  amount: number;
  s3PdfUrl: string;
  status: 'PENDING' | 'PAID' | 'FAILED';
  createdAt: string;
}

export interface VietQrResponse {
  invoiceNumber: string;
  amountUsd: number;
  amountVnd: number;
  bankId: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  transferMemo: string;
  qrImageUrl: string;
  /** True when the backend runs in payment sandbox mode (demo environments). */
  sandbox: boolean;
}

export interface WebhookEndpoint {
  id: string;
  organizationId: string;
  targetUrl: string;
  events: string;
  status: string;
  /** First characters of the signing secret; the secret itself is shown only once. */
  secretPreview: string;
  createdBy: string | null;
  createdAt: string;
}

/** Returned when an endpoint is created or its secret rotated. */
export interface WebhookWithSecret extends WebhookEndpoint {
  secret: string;
}

export interface WebhookDeliveryLog {
  id: string;
  eventType: string;
  payload: string;
  responseStatus: number;
  responseBody: string;
  latencyMs?: number;
  retryCount?: number;
  status?: string;
  success: boolean;
  createdAt: string;
}

export interface ApiKeyItem {
  id: string;
  organizationId: string;
  keyName: string;
  keyPrefix: string;
  maskedKey: string;
  allowedApis: string[];
  ipWhitelist?: string | null;
  rateLimitPerMinute: number;
  isActive: boolean;
  expiresAt?: string | null;
  lastUsedAt?: string | null;
  createdAt: string;
  createdBy?: string | null;
}

/** Only the create response carries the plaintext key, exactly once. */
export interface CreatedApiKey extends ApiKeyItem {
  apiKey: string;
}

export interface CreateApiKeyDto {
  keyName: string;
  allowedApis?: string[];
  ipWhitelist?: string;
  rateLimitPerMinute?: number;
  expiresAt?: string;
}

export interface PublicServiceStatus {
  name: string;
  category: string;
  status: 'OPERATIONAL' | 'DEGRADED' | 'DOWN';
  latencyMs: number;
}

/** GET /public/status — see PublicStatusResponse in contracts/openapi.json. */
export interface PublicStatusData {
  overallStatus: 'ALL_SYSTEMS_OPERATIONAL' | 'DEGRADED_PERFORMANCE' | 'MAJOR_OUTAGE';
  uptimeSeconds: number;
  overallUptime: string;
  avgLatencyMs: number;
  servicesCount: number;
  services: PublicServiceStatus[];
  lastUpdated: string;
}

export interface Coupon {
  id: string;
  code: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  maxUses: number;
  timesUsed: number;
  expiresAt: string;
  status: string;
  discountedAmount?: number;
  finalPrice?: number;
}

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

export interface CreateAlertDto {
  thresholdPercentage: number;
  channel: string;
  destination?: string;
}

export interface TeamMember {
  id: string;
  organizationId: string;
  userId?: string | null;
  invitedEmail: string;
  role: MemberRole;
  status: 'ACTIVE' | 'PENDING' | 'REVOKED';
  createdAt: string;
  /** Present once the invite has been accepted by a registered user. */
  user?: { id: string; email: string; fullName: string } | null;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  createdAt: string;
  members: TeamMember[];
}

export interface TeamInviteDto {
  email: string;
  role: string;
}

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

export interface IpFirewallRule {
  id: string;
  ruleType: 'ALLOW' | 'DENY';
  cidrIp: string;
  description?: string;
  isActive: boolean;
  blockedHits: number;
  createdAt: string;
}

export interface CreateFirewallDto {
  ruleType: string;
  cidrIp: string;
  description?: string;
}

/** A per-path rule on one upstream API; `httpMethod` '*' matches every method. */
export interface EndpointPolicy {
  id: string;
  upstreamApiId: string;
  upstreamApi?: { slug: string; name: string };
  endpointPath: string;
  httpMethod: string;
  isPiiMaskingEnabled: boolean;
  isActive: boolean;
  createdAt: string;
}

export interface CreateEndpointPolicyDto {
  upstreamApiId: string;
  endpointPath: string;
  httpMethod: string;
  isPiiMaskingEnabled: boolean;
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

export interface TrafficReplayJob {
  id: string;
  name: string;
  targetEnvUrl: string;
  recordedRequestsCount: number;
  successCount: number;
  failedCount: number;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  createdAt: string;
}

export interface CreateReplayJobDto {
  name: string;
  targetEnvUrl: string;
  requestCount: number;
}

export interface SlaProbe {
  id: string;
  name: string;
  targetUrl: string;
  httpMethod: string;
  expectedStatus: number;
  checkIntervalSeconds: number;
  lastLatencyMs: number;
  uptimePercentage: number;
  status: 'HEALTHY' | 'DEGRADED' | 'DOWN';
  lastCheckedAt?: string;
  createdAt: string;
}

export interface CreateSlaProbeDto {
  name: string;
  targetUrl: string;
  httpMethod?: string;
  expectedStatus?: number;
  checkIntervalSeconds?: number;
}
