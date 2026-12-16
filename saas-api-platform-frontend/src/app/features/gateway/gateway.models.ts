export interface UpstreamApi {
  id: string;
  slug: string;
  name: string;
  description?: string | null;
  baseUrl: string;
  timeoutMs: number;
  cacheTtlSeconds: number;
  rateLimitPerMinute: number;
  isActive: boolean;
  createdAt: string;
  /** e.g. "/gw/acme/fx-rates" — returned by the list endpoint. */
  gatewayPath?: string;
  _count?: { policies: number };
}

export interface UpstreamApiForm {
  slug: string;
  name: string;
  description?: string;
  baseUrl: string;
  timeoutMs: number;
  cacheTtlSeconds: number;
  rateLimitPerMinute: number;
}

export interface UsageSummary {
  windowHours: number;
  totalRequests: number;
  requestsLastMinute: number;
  successRate: number;
  rateLimited: number;
  serverErrors: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  activeApiKeys: number;
  upstreamApis: number;
  perApi: Array<{
    slug: string;
    name: string;
    calls: number;
    errors: number;
    p95LatencyMs: number;
  }>;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface GatewayCall {
  orgSlug: string;
  apiSlug: string;
  method: HttpMethod;
  path: string;
  query: string;
  apiKey: string;
  body?: string;
}

export interface GatewayCallResult {
  status: number;
  durationMs: number;
  headers: Record<string, string>;
  body: string;
}
