import { inCidr, parseIp } from '../../../shared/net/ip-ranges';

export interface FirewallRuleSpec {
  id: string;
  ruleType: string; // ALLOW | DENY
  cidrIp: string;
  isActive: boolean;
}

export class CidrMatcherRules {
  /** IPv4 and IPv6. An address only matches ranges of its own family. */
  static matchesCidr(rawIp: string, cidr: string): boolean {
    // A local caller is 127.0.0.1 in rules, whichever way it connected.
    const ip = parseIp(rawIp.trim() === '::1' ? '127.0.0.1' : rawIp);
    return ip !== null && inCidr(ip, cidr);
  }

  /**
   * DENY rules win. If at least one ALLOW rule exists the list becomes an
   * allow-list: an IP that matches no ALLOW rule is rejected too.
   */
  static evaluate(
    clientIp: string,
    rules: FirewallRuleSpec[],
  ): { allowed: boolean; matchedRuleId?: string; reason?: 'DENIED' | 'NOT_ALLOWLISTED' } {
    const active = rules.filter((r) => r.isActive);
    const denied = active.find(
      (r) => r.ruleType === 'DENY' && this.matchesCidr(clientIp, r.cidrIp),
    );
    if (denied) return { allowed: false, matchedRuleId: denied.id, reason: 'DENIED' };

    const allowRules = active.filter((r) => r.ruleType === 'ALLOW');
    if (allowRules.length > 0 && !allowRules.some((r) => this.matchesCidr(clientIp, r.cidrIp))) {
      return { allowed: false, reason: 'NOT_ALLOWLISTED' };
    }
    return { allowed: true };
  }
}
