import { adminKeys } from '../shared/auth/admin-mfa';
import { z } from 'zod';

const DEV_JWT_SECRET = 'dev-only-secret-change-me-dev-only-secret-change-me';
const SECRETS = [
  'DATABASE_URL',
  'MONGODB_URI',
  'REDIS_PASSWORD',
  'REDIS_CACHE_PASSWORD',
  'JWT_SECRET',
  'PAYMENT_WEBHOOK_SECRET',
  'SMTP_PASSWORD',
  'GITHUB_CLIENT_SECRET',
  'GOOGLE_CLIENT_SECRET',
] as const;

/**
 * Environment contract. The app refuses to boot when a required variable is
 * missing or malformed, instead of failing later on the first request.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    CORS_ORIGIN: z.string().default('http://localhost:4200'),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(1),
    THROTTLE_ENABLED: z.enum(['true', 'false']).default('true'),
    LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),

    DATABASE_URL: z.string().url(),
    DATABASE_POOL_SIZE: z.coerce.number().int().positive().default(10),
    ADMIN_TOTP_SECRETS: z
      .string()
      .default('{}')
      .refine((value) => {
        try {
          adminKeys(value);
          return true;
        } catch {
          return false;
        }
      }, 'Expected distinct 32-character Base32 keys indexed by administrator UUID'),
    /** `gmail` needs only GMAIL_USER and GMAIL_APP_PASSWORD, `smtp` the SMTP_* settings. */
    MAIL_PROVIDER: z.enum(['disabled', 'gmail', 'smtp']).default('disabled'),
    LOCAL_MAILBOX: z.enum(['true', 'false']).default('false'),
    GMAIL_USER: z.string().optional(),
    GMAIL_APP_PASSWORD: z.string().optional(),
    SMTP_HOST: z.string().optional(),
    /** 465 uses TLS from the first byte, every other port switches to it with STARTTLS. */
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    /** Address the emails come from. */
    SMTP_FROM: z.string().optional(),
    MAIL_TOKEN_SECRET: z.string().optional(),
    MAIL_CONSOLE_URL: z.string().optional(),
    /** Sign-in with GitHub and Google. Each is on once both of its settings are there. */
    GITHUB_CLIENT_ID: z.string().optional(),
    GITHUB_CLIENT_SECRET: z.string().optional(),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    /** Origins of this API and of the console as browsers see them, for that sign-in. */
    OAUTH_API_URL: z.string().default('http://localhost:3000'),
    OAUTH_CONSOLE_URL: z.string().default('http://localhost:4200'),
    MONGODB_URI: z.string().optional(),
    /**
     * Days before old rows are deleted every night. Not below 30: the dashboards count
     * the requests of the last 30 days from these logs.
     */
    LOG_RETENTION_DAYS: z.coerce.number().int().min(30).max(3650).default(30),
    NOTIFICATION_RETENTION_DAYS: z.coerce.number().int().min(30).max(3650).default(90),
    REDIS_PASSWORD: z.string().optional(),
    REDIS_HOST: z.string().default('localhost'),
    REDIS_PORT: z.coerce.number().int().positive().default(6379),
    /** A Redis only for cached upstream answers. Without it they share the main one. */
    REDIS_CACHE_HOST: z.string().optional(),
    REDIS_CACHE_PORT: z.coerce.number().int().positive().default(6379),
    REDIS_CACHE_PASSWORD: z.string().optional(),

    JWT_SECRET: z.string().min(32).default(DEV_JWT_SECRET),
    /** Access tokens are short-lived; sessions continue through refresh-token rotation. */
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    JWT_REFRESH_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(7 * 24 * 3600),
    /** A refresh token replayed within this window is a second tab, not theft. */
    JWT_REFRESH_REUSE_GRACE_SECONDS: z.coerce.number().int().min(0).max(120).default(20),

    /** Encrypts stored secrets (webhook signing). 32 random bytes in hex; `openssl rand -hex 32`. */
    DATA_ENCRYPTION_KEY: z
      .string()
      .regex(/^([a-f0-9]{64})?$/i, 'Expected 64 hex characters')
      .optional(),

    PAYMENT_WEBHOOK_SECRET: z.string().min(16).default('dev-only-payment-webhook-secret'),
    PAYMENTS_SANDBOX: z.enum(['true', 'false']).default('false'),
    PAYMENTS_ENABLED: z.enum(['true', 'false']).default('false'),
    /** Issues every organization's invoice shortly after each month ends. */
    INVOICING_ENABLED: z.enum(['true', 'false']).default('false'),
    USD_VND_RATE: z.coerce.number().positive().default(25450),
    VIETQR_BANK_ID: z.string().default('vietcombank'),
    VIETQR_BANK_NAME: z.string().default('Vietcombank'),
    VIETQR_ACCOUNT_NO: z.string().default('0000000000'),
    VIETQR_ACCOUNT_NAME: z.string().default('SAAS API PLATFORM'),

    /** Comma-separated hostnames allowed to resolve to private IPs (docker services in dev). */
    OUTBOUND_ALLOW_PRIVATE_HOSTS: z.string().default(''),
  })
  .superRefine((env, ctx) => {
    if (
      env.NODE_ENV === 'production' &&
      (env.THROTTLE_ENABLED !== 'true' || env.OUTBOUND_ALLOW_PRIVATE_HOSTS.trim())
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Production requires throttling and prohibits private upstream exceptions',
      });
    }
    if (env.MAIL_PROVIDER !== 'disabled' && env.NODE_ENV !== 'test') {
      const origin = env.MAIL_CONSOLE_URL;
      const allowed =
        origin &&
        z.string().url().safeParse(origin).success &&
        new URL(origin).origin === origin &&
        (origin.startsWith('https://') ||
          (env.NODE_ENV === 'development' &&
            /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)));
      const email = z.string().email();
      const account =
        env.MAIL_PROVIDER === 'gmail'
          ? email.safeParse(env.GMAIL_USER).success &&
            /^[a-z0-9]{16}$/i.test(env.GMAIL_APP_PASSWORD ?? '')
          : /^[a-z0-9.-]+$/i.test(env.SMTP_HOST ?? '') &&
            env.SMTP_USER &&
            env.SMTP_PASSWORD &&
            email.safeParse(env.SMTP_FROM).success;
      if (
        !allowed ||
        !account ||
        !/^[a-f0-9]{64}$/i.test(env.MAIL_TOKEN_SECRET ?? '') ||
        env.MAIL_TOKEN_SECRET === env.JWT_SECRET
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['MAIL_PROVIDER'],
          message:
            (env.MAIL_PROVIDER === 'gmail'
              ? 'Gmail requires a valid sender, app password'
              : 'SMTP requires a host name, user, password, sender address') +
            ', independent 32-byte hex secret and console origin',
        });
      }
    }
    for (const name of ['GITHUB', 'GOOGLE'] as const) {
      const id = env[`${name}_CLIENT_ID`];
      if (Boolean(id) !== Boolean(env[`${name}_CLIENT_SECRET`])) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [`${name}_CLIENT_ID`],
          message: `Sign-in needs both ${name}_CLIENT_ID and ${name}_CLIENT_SECRET, or neither`,
        });
      }
      if (!id) continue;
      for (const setting of ['OAUTH_API_URL', 'OAUTH_CONSOLE_URL'] as const) {
        const url = env[setting];
        const valid = z.string().url().safeParse(url).success && new URL(url).origin === url;
        if (!valid || (env.NODE_ENV === 'production' && !url.startsWith('https://'))) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [setting],
            message: 'Expected an origin such as https://app.example.com, with HTTPS in production',
          });
        }
      }
    }
    if (env.NODE_ENV === 'production' && env.LOCAL_MAILBOX === 'true') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['LOCAL_MAILBOX'],
        message: 'Local mail is for development only',
      });
    }
    if (
      env.NODE_ENV === 'production' &&
      (env.PAYMENTS_SANDBOX === 'true' || env.PAYMENTS_ENABLED === 'true')
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Production requires disabled payments until provider approval',
      });
    }
    // The example files use values with these words. The database passwords are in the URLs.
    const examples = SECRETS.filter((name) => env[name]?.includes('change-me'));
    if (env.NODE_ENV === 'production' && examples.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [examples.join(', ')],
        message: 'Production requires real secrets instead of the example values',
      });
    }
    if (env.NODE_ENV === 'production' && !env.DATA_ENCRYPTION_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATA_ENCRYPTION_KEY'],
        message: 'DATA_ENCRYPTION_KEY must be set in production',
      });
    }
    if (env.NODE_ENV === 'production' && env.JWT_SECRET === DEV_JWT_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET must be set explicitly in production',
      });
    }
    if (env.NODE_ENV === 'production' && env.PAYMENT_WEBHOOK_SECRET.startsWith('dev-only')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PAYMENT_WEBHOOK_SECRET'],
        message: 'PAYMENT_WEBHOOK_SECRET must be set explicitly in production',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return parsed.data;
}
