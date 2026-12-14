import {
  generateSecretKey,
  maskApiKey,
  maskPiiData,
  signHmacSha256,
} from './crypto.util';

describe('crypto.util', () => {
  it('generates and masks API keys cleanly', () => {
    const key = generateSecretKey('sk_live_');
    expect(key.startsWith('sk_live_')).toBe(true);
    const masked = maskApiKey(key);
    expect(masked).toContain('...');
    expect(masked.length).toBeLessThan(key.length);
  });

  it('produces deterministic HMAC-SHA256 webhook signatures', () => {
    const sig1 = signHmacSha256('{"event":"invoice.paid"}', 'whsec_test');
    const sig2 = signHmacSha256('{"event":"invoice.paid"}', 'whsec_test');
    expect(sig1).toBe(sig2);
    expect(sig1).toHaveLength(64);
  });

  it('masks email addresses, card numbers, and phone numbers in PII preview', () => {
    const raw =
      'Customer nvhao.dev@gmail.com paid with 4111-1111-1111-4242 phone 0356508089';
    const masked = maskPiiData(raw);
    expect(masked).toContain('nv***@gmail.com');
    expect(masked).toContain('****-****-****-4242');
    expect(masked).toContain('0356****89');
  });
});
