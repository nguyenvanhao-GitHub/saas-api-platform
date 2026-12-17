import { DemoAccount } from './demo-account';

export const environment = {
  production: true,
  // Same origin as the console: the reverse proxy (nginx/default.conf) routes
  // /api, /gw and /socket.io to the backend, so no CORS and the refresh cookie just works.
  apiBaseUrl: '/api/v1',
  /** Next.js public site (docker compose publishes it on :3001). */
  portalUrl: 'http://localhost:3001',
  /**
   * A public demo publishes only the read-only account. Admin and owner
   * passwords come from SEED_ADMIN_PASSWORD / SEED_DEV_PASSWORD on the server.
   */
  demoAccounts: [
    {
      label: 'Viewer (chỉ xem)',
      email: 'viewer@saas-platform.com',
      password: 'Viewer@123456',
      tone: 'emerald',
    },
  ] as DemoAccount[],
};
