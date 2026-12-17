/** Where the stack under test lives. Defaults match docker compose behind nginx. */
export const env = {
  /** Origin that serves /gw/... (nginx in compose, the backend itself in local dev). */
  gatewayUrl: process.env.E2E_GATEWAY_URL ?? process.env.E2E_BASE_URL ?? 'http://localhost',
  /** Address of services/sample-upstream as the backend sees it. */
  upstreamUrl: process.env.E2E_UPSTREAM_URL ?? 'http://sample-upstream:4000',
};

export function unique(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
}
