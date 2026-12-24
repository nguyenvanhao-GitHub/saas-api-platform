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
