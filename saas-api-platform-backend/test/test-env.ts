/**
 * Environment for the e2e suite. Tests run against a real PostgreSQL and Redis
 * (docker compose locally, service containers in CI), never against mocks, so
 * SQL, constraints, transactions and Lua scripts are all exercised for real.
 */
if (process.env.NODE_ENV === 'production') throw new Error('Refusing production test environment');
process.env.NODE_ENV = 'test';
process.env.ADMIN_TOTP_SECRETS = '{}';
process.env.MAIL_PROVIDER = 'disabled';
process.env.DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  'postgresql://postgres:postgres@127.0.0.1:15432/saas_api_platform_test?schema=public';
process.env.REDIS_PASSWORD = '';
process.env.REDIS_HOST = '127.0.0.1';
process.env.REDIS_PORT = process.env.E2E_REDIS_PORT ?? '16379';
process.env.JWT_SECRET ??= 'e2e-test-secret-e2e-test-secret-e2e-test';
// Sign-in with other accounts is on; oauth.e2e-spec.ts answers in place of the providers.
process.env.GITHUB_CLIENT_ID = 'e2e-github';
process.env.GITHUB_CLIENT_SECRET = 'e2e-github-secret';
process.env.GOOGLE_CLIENT_ID = 'e2e-google';
process.env.GOOGLE_CLIENT_SECRET = 'e2e-google-secret';
process.env.OAUTH_API_URL = 'http://localhost:3000';
process.env.OAUTH_CONSOLE_URL = 'http://localhost:4200';
process.env.PAYMENT_WEBHOOK_SECRET ??= 'e2e-payment-webhook-secret';
process.env.PAYMENTS_SANDBOX = 'true';
process.env.PAYMENTS_ENABLED = 'false';
process.env.USD_VND_RATE = '25450';
process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS ??= 'localhost,127.0.0.1';
process.env.THROTTLE_ENABLED ??= 'false';
// Short, so the replay test can step past it.
process.env.JWT_REFRESH_REUSE_GRACE_SECONDS ??= '1';
delete process.env.MONGODB_URI;
