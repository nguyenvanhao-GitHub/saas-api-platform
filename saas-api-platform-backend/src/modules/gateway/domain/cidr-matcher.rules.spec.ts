import { CidrMatcherRules } from './cidr-matcher.rules';

describe('CidrMatcherRules (Domain)', () => {
  it('matches IPv4 CIDR ranges accurately including IPv6-mapped IPv4', () => {
    expect(CidrMatcherRules.matchesCidr('192.168.1.42', '192.168.1.0/24')).toBe(true);
    expect(CidrMatcherRules.matchesCidr('192.168.2.1', '192.168.1.0/24')).toBe(false);
    expect(CidrMatcherRules.matchesCidr('::ffff:10.0.5.9', '10.0.5.9/32')).toBe(true);
  });

  it('matches IPv6 addresses and ranges, however they are written', () => {
    expect(CidrMatcherRules.matchesCidr('2001:db8::42', '2001:db8::/32')).toBe(true);
    expect(CidrMatcherRules.matchesCidr('2001:DB8:0:0:0:0:0:42', '2001:db8::42')).toBe(true);
    expect(CidrMatcherRules.matchesCidr('2001:db9::42', '2001:db8::/32')).toBe(false);
    expect(CidrMatcherRules.matchesCidr('::ffff:a00:509', '10.0.5.0/24')).toBe(true);
    expect(CidrMatcherRules.matchesCidr('::1', '127.0.0.1/32')).toBe(true);
    // One family never matches the other, not even with the widest range.
    expect(CidrMatcherRules.matchesCidr('2001:db8::42', '0.0.0.0/0')).toBe(false);
    expect(CidrMatcherRules.matchesCidr('8.8.8.8', '::/0')).toBe(false);
  });

  it('blocks IPs matching an active DENY rule and ignores inactive rules', () => {
    const rules = [
      { id: 'r1', ruleType: 'DENY', cidrIp: '203.0.113.0/24', isActive: true },
      { id: 'r2', ruleType: 'DENY', cidrIp: '127.0.0.1/32', isActive: false },
    ];

    expect(CidrMatcherRules.evaluate('203.0.113.88', rules)).toEqual({
      allowed: false,
      matchedRuleId: 'r1',
      reason: 'DENIED',
    });
    expect(CidrMatcherRules.evaluate('127.0.0.1', rules)).toEqual({
      allowed: true,
    });
  });

  it('switches to allow-list mode as soon as one ALLOW rule exists', () => {
    const rules = [
      { id: 'office', ruleType: 'ALLOW', cidrIp: '198.51.100.0/24', isActive: true },
      { id: 'bad-host', ruleType: 'DENY', cidrIp: '198.51.100.66/32', isActive: true },
    ];
    expect(CidrMatcherRules.evaluate('198.51.100.10', rules)).toEqual({ allowed: true });
    expect(CidrMatcherRules.evaluate('8.8.8.8', rules)).toEqual({
      allowed: false,
      reason: 'NOT_ALLOWLISTED',
    });
    // DENY beats ALLOW for the same address.
    expect(CidrMatcherRules.evaluate('198.51.100.66', rules).allowed).toBe(false);
  });
});
