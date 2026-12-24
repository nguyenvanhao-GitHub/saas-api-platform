import { Schemas } from '../api';

export type PublicServiceStatus = Schemas['ServiceStatusResponse'];
/** GET /public/status. */
export type PublicStatusData = Schemas['PublicStatusResponse'];

export type AdminDashboard = Schemas['AdminDashboardResponse'];
export type DeveloperDashboard = Schemas['DeveloperDashboardResponse'];
export type AuditLog = Schemas['AuditLogResponse'];

export type AppNotification = Schemas['NotificationResponse'];
export type UnreadCount = Schemas['UnreadCountResponse'];

export type UsageAlert = Schemas['UsageAlertResponse'];
export type CreateAlertDto = Schemas['CreateUsageAlertDto'];

export type AnalyticsOverview = Schemas['AnalyticsOverviewResponse'];
/** One hour of traffic; `bucket` is its start, ISO 8601 (UTC). */
export type TimeSeriesPoint = Schemas['TrafficHourResponse'];
export type EndpointUsage = Schemas['EndpointTrafficResponse'];

export type RequestTrace = Schemas['RequestTraceResponse'];
export type TraceWaterfall = Schemas['TraceWaterfallResponse'];
export type TraceSpan = Schemas['TraceSpanResponse'];
