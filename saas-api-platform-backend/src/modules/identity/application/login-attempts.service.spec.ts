import { ConfigService } from '@nestjs/config';
import { AuditService } from '../../../shared/audit/audit.service';
import { RequestContext } from '../../../shared/http/request-context';
import { RedisService } from '../../../shared/redis/redis.service';
import { LoginAttempts } from './login-attempts.service';

const EMAIL = 'dev@test.local';
const account = { id: 'u-1', email: EMAIL };

function setup() {
  // The in-memory store of RedisService behaves like Redis here.
  const redis = new RedisService({ get: () => undefined } as unknown as ConfigService);
  const audit = { record: jest.fn() };
  const attempts = new LoginAttempts(redis, audit as unknown as AuditService);
  const from = <T>(clientIp: string, work: () => Promise<T>) =>
    RequestContext.run({ correlationId: 'c', clientIp, locale: 'en' }, work);
  const fail = async (times: number, ip: (i: number) => string, what?: 'code') => {
    for (let i = 0; i < times; i++)
      await from(ip(i), () => attempts.failed(EMAIL, account, what ?? 'password'));
  };
  const allowed = (ip: string, email = EMAIL) => from(ip, () => attempts.assertAllowed(email));
  return { attempts, audit, fail, allowed, from };
}

describe('LoginAttempts', () => {
  it('stops one address after ten failures but lets the owner in from elsewhere', async () => {
    const { fail, allowed, audit } = setup();
    await fail(9, () => '203.0.113.1');
    await allowed('203.0.113.1');
    await fail(1, () => '203.0.113.1');
    await expect(allowed('203.0.113.1')).rejects.toMatchObject({
      status: 429,
      response: { code: 'TOO_MANY_ATTEMPTS' },
      headers: { 'Retry-After': '900' },
    });
    await allowed('203.0.113.2');
    await allowed('203.0.113.1', 'other@test.local');
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record.mock.calls[0]).toMatchObject([
      { userId: 'u-1', email: EMAIL },
      { action: 'LOGIN_BLOCKED' },
    ]);
  });

  it('stops everybody once an account was tried from many addresses', async () => {
    const { fail, allowed } = setup();
    await fail(50, (i) => `198.51.100.${i}`);
    await expect(allowed('203.0.113.9')).rejects.toMatchObject({ status: 429 });
  });

  it('allows few wrong codes, wherever they come from', async () => {
    const { fail, allowed } = setup();
    await fail(10, (i) => `198.51.100.${i}`, 'code');
    await expect(allowed('203.0.113.9')).rejects.toMatchObject({ status: 429 });
  });

  it('starts over after a successful login', async () => {
    const { attempts, fail, allowed, from } = setup();
    await fail(10, () => '203.0.113.1');
    await from('203.0.113.1', () => attempts.clear(EMAIL));
    await allowed('203.0.113.1');
  });

  it('counts addresses nobody registered without writing to the audit log', async () => {
    const { attempts, audit, allowed, from } = setup();
    for (let i = 0; i < 10; i++)
      await from('203.0.113.1', () => attempts.failed('nobody@test.local', null));
    await expect(allowed('203.0.113.1', 'nobody@test.local')).rejects.toMatchObject({
      status: 429,
    });
    expect(audit.record).not.toHaveBeenCalled();
  });
});
