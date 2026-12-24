import { HttpStatus, Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { AuditService } from '../../../shared/audit/audit.service';
import { AppException } from '../../../shared/http/app-exception';
import { RequestContext } from '../../../shared/http/request-context';
import { t } from '../../../shared/i18n/translate';
import { RedisService } from '../../../shared/redis/redis.service';

const WINDOW_SECONDS = 15 * 60;
/**
 * Failures allowed per window. The limit per address stops one guesser without
 * locking the owner of the account out; the one per account stops a guesser with
 * many addresses. Codes are short, and trying one needs the password already.
 */
const LIMITS = { address: 10, account: 50, code: 10 } as const;

interface Account {
  id: string;
  email: string;
}

/** Slows down guessing passwords and authenticator codes, whatever address it comes from. */
@Injectable()
export class LoginAttempts {
  constructor(
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  /** Throws 429 once an account had too many failures. Asked before the password is checked. */
  async assertAllowed(email: string): Promise<void> {
    const keys = this.keys(email);
    const used = await Promise.all(Object.values(keys).map((key) => this.redis.get(key)));
    const limits = Object.values(LIMITS);
    if (used.every((count, i) => Number(count) < limits[i])) return;
    throw new AppException(
      HttpStatus.TOO_MANY_REQUESTS,
      'TOO_MANY_ATTEMPTS',
      t('auth.too_many_attempts', { minutes: WINDOW_SECONDS / 60 }),
      { 'Retry-After': String(WINDOW_SECONDS) },
    );
  }

  /** `account` is null for an address nobody registered: it is counted all the same. */
  async failed(email: string, account: Account | null, what: 'password' | 'code' = 'password') {
    const keys = this.keys(email);
    const counters = what === 'code' ? (['code'] as const) : (['address', 'account'] as const);
    for (const counter of counters) {
      const count = await this.redis.incr(keys[counter], WINDOW_SECONDS);
      if (count !== LIMITS[counter] || !account) continue;
      await this.audit.record(
        { userId: account.id, email: account.email },
        {
          action: 'LOGIN_BLOCKED',
          resourceType: 'AUTH',
          resourceId: account.id,
          description: `${count} failed attempts (${what})`,
        },
      );
    }
  }

  /** After a successful login or a new password. */
  async clear(email: string): Promise<void> {
    await this.redis.del(...Object.values(this.keys(email)));
  }

  private keys(email: string): Record<keyof typeof LIMITS, string> {
    const key = (...parts: string[]) =>
      `login:fail:${createHash('sha256').update(parts.join('|')).digest('hex')}`;
    return {
      address: key('address', email, RequestContext.get()?.clientIp ?? ''),
      account: key('account', email),
      code: key('code', email),
    };
  }
}
