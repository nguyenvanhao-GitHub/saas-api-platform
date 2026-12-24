import { DemoAccount } from './demo-account';

export const environment = {
  production: false,
  apiBaseUrl: 'http://localhost:3000/api/v1',
  /** Next.js public site with the developer docs (saas-api-platform-portal). */
  portalUrl: 'http://localhost:3001',
  /** Local seed accounts (prisma/seed.ts defaults). */
  demoAccounts: [
    { label: 'Developer', email: 'dev@saas-platform.com', password: 'Dev@123456', tone: 'brand' },
    {
      label: 'Viewer',
      email: 'viewer@saas-platform.com',
      password: 'Viewer@123456',
      tone: 'emerald',
    },
    { label: 'Admin', email: 'admin@saas-platform.com', password: 'Admin@123456', tone: 'rose' },
  ] as DemoAccount[],
};
