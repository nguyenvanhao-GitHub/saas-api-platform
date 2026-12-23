import { generateSecretKey, maskApiKey, maskPiiData, signHmacSha256 } from './crypto.util';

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
    const raw = 'Customer nvhao.dev@gmail.com paid with 4111-1111-1111-4242 phone 0356508089';
    const masked = maskPiiData(raw);
    expect(masked).toContain('nv***@gmail.com');
    expect(masked).toContain('****-****-****-4242');
    expect(masked).toContain('0356****89');
  });

  it.each([
    ['3400 000000 00009', '****-****-****-0009'], // American Express, 15 digits
    ['30569309025904', '****-****-****-5904'], // Diners Club, 14 digits
    ['4222222222222', '****-****-****-2222'], // Visa, 13 digits
    ['6304000000000000000', '****-****-****-0000'], // Maestro, 19 digits
    ['+84912345678', '+84912****78'],
    ['+84 912 345 678', '+84912****78'],
    ['0912 345 678', '0912****78'],
  ])('masks %s', (raw, masked) => {
    expect(maskPiiData(`before ${raw}, after`)).toBe(`before ${masked}, after`);
  });

  it.each([
    '1734912345678', // a time in milliseconds
    '340000000000001', // like American Express, but the check digit is wrong
    '0212345678', // not a mobile number
    'order-0912345678901',
  ])('leaves %s alone', (raw) => {
    expect(maskPiiData(`before ${raw} after`)).toBe(`before ${raw} after`);
  });
});
