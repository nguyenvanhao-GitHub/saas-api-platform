import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';
import { TOTP } from 'otpauth';
import { RedisService } from '../redis/redis.service';
import { t } from '../i18n/translate';
import { AppException } from '../http/app-exception';

export function adminKeys(value: string): Record<string, string> {
  const keys = JSON.parse(value || '{}');
  if (
    !keys ||
    Array.isArray(keys) ||
    typeof keys !== 'object' ||
    Object.entries(keys).some(
      ([id, seed]) =>
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id) ||
        typeof seed !== 'string' ||
        !/^[A-Z2-7]{32}$/.test(seed),
    ) ||
    new Set(Object.values(keys)).size !== Object.keys(keys).length
  )
    throw Error('Invalid administrator MFA configuration');
  return keys;
}
type Account = { id: string; role: string };
function key(config: ConfigService, user: Account) {
  if (user.role !== 'ADMIN') return;
  const keys = adminKeys(config.get<string>('ADMIN_TOTP_SECRETS', '{}'));
  const seed = Object.prototype.hasOwnProperty.call(keys, user.id) ? keys[user.id] : undefined;
  if (!seed && config.get('NODE_ENV') === 'production')
    throw new ForbiddenException(t('auth.mfa_unavailable'));
  return seed;
}
const marker = (seed: string) => createHash('sha256').update(seed).digest('hex');

export function requireCurrentFactor(config: ConfigService, user: Account, factor?: string) {
  const secret = key(config, user);
  if ((secret ? marker(secret) : undefined) !== factor)
    throw new UnauthorizedException(t('auth.token_revoked'));
}

export async function verifyAdminFactor(
  config: ConfigService,
  redis: RedisService,
  user: Account,
  code?: string,
) {
  const secret = key(config, user);
  if (!secret) return;
  if (!code) throw new AppException(401, 'MFA_REQUIRED', t('auth.mfa_required'));
  const otp = new TOTP({ secret, period: 30, digits: 6 });
  const timestamp = Date.now();
  const delta = otp.validate({ token: code, timestamp, window: 1 });
  if (
    delta === null ||
    !(await redis.setIfAbsent(
      'lock:mfa:' + user.id + ':' + (Math.floor(timestamp / 30000) + delta),
      '1',
      120,
    ))
  )
    throw new AppException(401, 'MFA_INVALID', t('auth.mfa_invalid'));
  return marker(secret);
}
