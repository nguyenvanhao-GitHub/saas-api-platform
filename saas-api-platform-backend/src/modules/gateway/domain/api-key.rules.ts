import { createHash, randomBytes } from 'crypto';
import { CidrMatcherRules } from './cidr-matcher.rules';

const KEY_PATTERN = /^sk_live_[A-Za-z0-9_-]{32}$/;

/**
 * API keys are shown to the customer once and stored only as a SHA-256 hash.
 * A fast hash is fine here (unlike passwords): keys carry 192 bits of
 * randomness, so there is nothing to brute-force, and lookups stay O(1)
 * through a unique index on the hash.
 */
export const ApiKeyRules = {
  generate(): string {
    return `sk_live_${randomBytes(24).toString('base64url')}`;
  },

  hash(key: string): string {
    return createHash('sha256').update(key, 'utf8').digest('hex');
  },

  /** Safe to show in lists: "sk_live_Ab3d". */
  prefix(key: string): string {
    return key.slice(0, 12);
  },

  /** Cheap pre-check that avoids a cache/DB round trip for obvious garbage. */
  looksValid(key: string | undefined): key is string {
    return typeof key === 'string' && KEY_PATTERN.test(key);
  },

  /** An empty scope list means "every API of the organization". */
  allowsApi(allowedApis: readonly string[], apiSlug: string): boolean {
    return allowedApis.length === 0 || allowedApis.includes(apiSlug);
  },

  allowsIp(ipWhitelist: string | null, clientIp: string): boolean {
    if (!ipWhitelist?.trim()) return true;
    return ipWhitelist
      .split(',')
      .map((cidr) => cidr.trim())
      .filter(Boolean)
      .some((cidr) => CidrMatcherRules.matchesCidr(clientIp, cidr));
  },

  isExpired(expiresAt: Date | string | null, now = new Date()): boolean {
    return expiresAt !== null && new Date(expiresAt).getTime() <= now.getTime();
  },
};
