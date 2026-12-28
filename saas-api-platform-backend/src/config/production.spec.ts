import { ConfigService } from '@nestjs/config';
import { requireCurrentFactor } from '../shared/auth/admin-mfa';
import { envSchema } from './env.validation';
import { assertTestDatabase } from '../../test/database-safety';

describe('deployment boundaries', () => {
  const env = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://localhost/service',
    JWT_SECRET: 'a'.repeat(40),
    PAYMENT_WEBHOOK_SECRET: 'b'.repeat(32),
    DATA_ENCRYPTION_KEY: 'c'.repeat(64),
  };
  it('rejects unprovisioned platform administrators and malformed seed maps', () => {
    const config = {
      get: (name: string, fallback: string) => (name === 'NODE_ENV' ? 'production' : fallback),
    } as unknown as ConfigService;
    expect(() => requireCurrentFactor(config, { id: 'admin', role: 'ADMIN' })).toThrow();
    expect(() => requireCurrentFactor(config, { id: 'owner', role: 'USER' })).not.toThrow();
    expect(envSchema.safeParse({ ...env, ADMIN_TOTP_SECRETS: 'invalid' }).success).toBe(false);
  });
  it('blocks demo network exceptions and disabled throttling in production', () => {
    expect(envSchema.safeParse({ ...env, THROTTLE_ENABLED: 'false' }).success).toBe(false);
    expect(
      envSchema.safeParse({ ...env, OUTBOUND_ALLOW_PRIVATE_HOSTS: 'sample-upstream' }).success,
    ).toBe(false);
  });
  it('turns sign-in with GitHub on only with both settings and an HTTPS address', () => {
    const id = { GITHUB_CLIENT_ID: 'id' };
    const both = { ...id, GITHUB_CLIENT_SECRET: 'secret' };
    const urls = {
      OAUTH_API_URL: 'https://app.example.com',
      OAUTH_CONSOLE_URL: 'https://app.example.com',
    };
    const accepts = (more: object) => envSchema.safeParse({ ...env, ...more }).success;
    expect(accepts({ GITHUB_CLIENT_ID: '', GITHUB_CLIENT_SECRET: '' })).toBe(true);
    expect(accepts({ ...both, ...urls })).toBe(true);
    expect(accepts({ ...id, ...urls })).toBe(false);
    expect(accepts(both)).toBe(false);
    expect(accepts({ ...both, ...urls, OAUTH_API_URL: 'https://app.example.com/' })).toBe(false);
  });
  it('requires a key for stored secrets', () => {
    for (const key of [undefined, '', 'short', 'z'.repeat(64)])
      expect(envSchema.safeParse({ ...env, DATA_ENCRYPTION_KEY: key }).success).toBe(false);
  });
  it.each<Record<string, string>>([
    { JWT_SECRET: 'local-compose-secret-change-me-local-compose' },
    { PAYMENT_WEBHOOK_SECRET: 'my-change-me-before-deploy' },
    { REDIS_PASSWORD: 'change-me-redis' },
    { REDIS_CACHE_PASSWORD: 'change-me-redis-cache' },
    { DATABASE_URL: 'postgresql://saas_runtime:change-me-runtime@postgres/service' },
    { MONGODB_URI: 'mongodb://saas_telemetry:change-me-telemetry@mongo/telemetry' },
  ])('refuses the example value in %p and names only the setting', (example) => {
    const result = envSchema.safeParse({ ...env, ...example });
    const [name] = Object.keys(example);
    expect(result.error?.issues).toMatchObject([{ path: [name] }]);
    expect(JSON.stringify(result.error?.issues)).not.toContain('change-me');
    expect(envSchema.safeParse({ ...env, NODE_ENV: 'development', ...example }).success).toBe(true);
  });
  it('defaults to payment off', () =>
    expect(envSchema.parse(env)).toMatchObject({
      PAYMENTS_ENABLED: 'false',
      PAYMENTS_SANDBOX: 'false',
    }));
  it.each(['PAYMENTS_ENABLED', 'PAYMENTS_SANDBOX'])('rejects %s in production', (field) =>
    expect(envSchema.safeParse({ ...env, [field]: 'true' }).success).toBe(false),
  );
  it('never deletes logs the 30-day dashboards still count', () => {
    expect(envSchema.parse(env)).toMatchObject({
      LOG_RETENTION_DAYS: 30,
      NOTIFICATION_RETENTION_DAYS: 90,
    });
    expect(envSchema.parse({ ...env, LOG_RETENTION_DAYS: '60' }).LOG_RETENTION_DAYS).toBe(60);
    for (const days of ['0', '29', 'never'])
      expect(envSchema.safeParse({ ...env, LOG_RETENTION_DAYS: days }).success).toBe(false);
  });
  it('requires a local test database and matching live connection', () => {
    const url = new URL('postgresql://localhost/saas_api_platform_test');
    expect(() => assertTestDatabase(url)).not.toThrow();
    expect(() => assertTestDatabase(url, 'saas_api_platform')).toThrow();
    expect(() => assertTestDatabase(new URL('postgresql://localhost/app'))).toThrow();
    expect(() =>
      assertTestDatabase(new URL('postgresql://remote/saas_api_platform_test')),
    ).toThrow();
  });
});
