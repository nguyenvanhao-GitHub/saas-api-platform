/**
 * Environment for the e2e suite. Tests run against a real PostgreSQL and Redis
 * (docker compose locally, service containers in CI), never against mocks, so
 * SQL, constraints, transactions and Lua scripts are all exercised for real.
 */
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??=
  'postgresql://postgres:postgres@localhost:5432/saas_api_platform_test?schema=public';
process.env.REDIS_HOST ??= 'localhost';
process.env.REDIS_PORT ??= '6379';
process.env.JWT_SECRET ??= 'e2e-test-secret-e2e-test-secret-e2e-test';
process.env.PAYMENT_WEBHOOK_SECRET ??= 'e2e-payment-webhook-secret';
process.env.PAYMENTS_SANDBOX ??= 'true';
process.env.OUTBOUND_ALLOW_PRIVATE_HOSTS ??= 'localhost,127.0.0.1';
process.env.THROTTLE_ENABLED ??= 'false';
// Short, so the replay test can step past it.
process.env.JWT_REFRESH_REUSE_GRACE_SECONDS ??= '1';
delete process.env.MONGODB_URI;
