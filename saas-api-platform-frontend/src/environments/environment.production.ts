import { DemoAccount } from './demo-account';

export const environment = {
  production: true,
  // Same origin as the console: the reverse proxy (nginx/default.conf) routes
  // /api, /gw and /socket.io to the backend, so no CORS and the refresh cookie just works.
  apiBaseUrl: '/api/v1',
  /** Next.js public site (docker compose publishes it on :3001). */
  portalUrl: 'http://localhost:3001',
  demoAccounts: [] as DemoAccount[],
};
