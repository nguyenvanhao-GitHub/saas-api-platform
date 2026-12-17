/**
 * Runtime configuration. Server-only values are read on the server; the
 * NEXT_PUBLIC_ ones are inlined into the client bundle at build time.
 */
export const config = {
  /** Where the portal's server reaches the NestJS API (inside Docker: http://backend:3000/api/v1). */
  apiBaseUrl: process.env.API_BASE_URL ?? 'http://localhost:3000/api/v1',
  /** Public origin of the gateway, shown in docs and code samples. */
  gatewayOrigin: process.env.NEXT_PUBLIC_GATEWAY_ORIGIN ?? 'http://localhost:3000',
  /** The Angular console, where customers sign in and manage keys. */
  consoleUrl: process.env.NEXT_PUBLIC_CONSOLE_URL ?? 'http://localhost:4200',
  /** Canonical origin of this portal, for metadata, sitemap and robots. */
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3001',
} as const;
