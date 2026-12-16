export interface FirewallRuleSpec {
  id: string;
  ruleType: string; // ALLOW | DENY
  cidrIp: string;
  isActive: boolean;
}

export class CidrMatcherRules {
  static normalizeIp(rawIp: string): string {
    const cleaned = (rawIp || '127.0.0.1').trim();
    if (cleaned === '::1') return '127.0.0.1';
    if (cleaned.startsWith('::ffff:')) return cleaned.slice(7);
    return cleaned;
  }

  static ipv4ToInt(ip: string): number | null {
    const parts = ip.split('.');
    if (parts.length !== 4) return null;
    let num = 0;
    for (const part of parts) {
      if (!/^\d+$/.test(part)) return null;
      const octet = Number(part);
      if (octet < 0 || octet > 255) return null;
      num = (num << 8) | octet;
    }
    return num >>> 0;
  }

  static matchesCidr(rawIp: string, cidr: string): boolean {
    const ip = this.normalizeIp(rawIp);
    const [networkIp, prefixStr] = (cidr || '').trim().split('/');
    const ipInt = this.ipv4ToInt(ip);
    const netInt = this.ipv4ToInt(networkIp);
    if (ipInt === null || netInt === null) return false;

    const prefix = prefixStr !== undefined ? Number(prefixStr) : 32;
    if (Number.isNaN(prefix) || prefix < 0 || prefix > 32) return false;
    if (prefix === 0) return true;

    const mask = (~0 << (32 - prefix)) >>> 0;
    return (ipInt & mask) === (netInt & mask);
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
