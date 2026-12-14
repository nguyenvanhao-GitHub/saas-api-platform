import { CidrMatcherRules } from './cidr-matcher.rules';

describe('CidrMatcherRules (Domain)', () => {
  it('matches IPv4 CIDR ranges accurately including IPv6-mapped IPv4', () => {
    expect(CidrMatcherRules.matchesCidr('192.168.1.42', '192.168.1.0/24')).toBe(
      true,
    );
    expect(CidrMatcherRules.matchesCidr('192.168.2.1', '192.168.1.0/24')).toBe(
      false,
    );
    expect(CidrMatcherRules.matchesCidr('::ffff:10.0.5.9', '10.0.5.9/32')).toBe(
      true,
    );
  });

  it('blocks IPs matching an active DENY rule and ignores inactive rules', () => {
    const rules = [
      { id: 'r1', ruleType: 'DENY', cidrIp: '203.0.113.0/24', isActive: true },
      { id: 'r2', ruleType: 'DENY', cidrIp: '127.0.0.1/32', isActive: false },
    ];

    expect(CidrMatcherRules.evaluate('203.0.113.88', rules)).toEqual({
      allowed: false,
      matchedRuleId: 'r1',
    });
    expect(CidrMatcherRules.evaluate('127.0.0.1', rules)).toEqual({
      allowed: true,
    });
  });
});
