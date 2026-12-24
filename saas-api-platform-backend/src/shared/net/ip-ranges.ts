import { isIPv4, isIPv6 } from 'net';

export interface ParsedIp {
  bits: 32 | 128;
  value: bigint;
}

function ipv4Value(ip: string): bigint {
  return ip.split('.').reduce((value, octet) => (value << 8n) | BigInt(octet), 0n);
}

/**
 * An address as a number, or null when the text is not an IP literal. IPv4 written as
 * IPv6 (`::ffff:10.0.0.1`, `::ffff:a00:1`) is the IPv4 address it stands for: a server
 * listening on both reports IPv4 clients that way.
 */
export function parseIp(text: string): ParsedIp | null {
  const ip = text.trim().replace(/^\[|\]$|%.*$/g, '');
  if (isIPv4(ip)) return { bits: 32, value: ipv4Value(ip) };
  if (!isIPv6(ip)) return null;

  const hextets = (part: string): bigint[] =>
    part
      .split(':')
      .filter(Boolean)
      .flatMap((group) => {
        if (!group.includes('.')) return [BigInt(`0x${group}`)];
        const value = ipv4Value(group);
        return [value >> 16n, value & 0xffffn];
      });
  const [head, tail] = ip.split('::').map(hextets);
  const groups = tail
    ? [...head, ...Array<bigint>(8 - head.length - tail.length).fill(0n), ...tail]
    : head;
  const value = groups.reduce((sum, group) => (sum << 16n) | group, 0n);
  return value >> 32n === 0xffffn ? { bits: 32, value: value & 0xffffffffn } : { bits: 128, value };
}

/** An address or a range in CIDR notation, IPv4 or IPv6. Null when it is neither. */
export function parseCidr(text: string): (ParsedIp & { prefix: number }) | null {
  const [address, prefix, ...rest] = text.trim().split('/');
  const ip = parseIp(address);
  if (!ip || rest.length || (prefix !== undefined && !/^\d{1,3}$/.test(prefix))) return null;
  const length = prefix === undefined ? ip.bits : Number(prefix);
  return length <= ip.bits ? { ...ip, prefix: length } : null;
}

export function inCidr(ip: ParsedIp, cidr: string): boolean {
  const range = parseCidr(cidr);
  if (!range || range.bits !== ip.bits) return false;
  const hostBits = BigInt(range.bits - range.prefix);
  return ip.value >> hostBits === range.value >> hostBits;
}

/**
 * Address ranges a server-side HTTP client must never be tricked into calling:
 * loopback, private networks, link-local (incl. the 169.254.169.254 cloud
 * metadata endpoint), carrier-grade NAT, multicast and reserved space.
 */
const BLOCKED = [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10',
  '127.0.0.0/8',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '224.0.0.0/4',
  '240.0.0.0/4',
  '::/96', // unspecified, loopback and the old IPv4-compatible form
  '64:ff9b:1::/48', // NAT64 inside one network
  '100::/64', // discard
  'fc00::/7', // unique local
  'fe80::/10', // link local
  'fec0::/10', // site local, retired
  'ff00::/8', // multicast
];

/** IPv6 ranges that carry an IPv4 address, and where in the address it starts. */
const EMBEDDED_V4: Array<[string, bigint]> = [
  ['64:ff9b::/96', 0n], // NAT64
  ['2002::/16', 80n], // 6to4
];

export function isPrivateIp(address: string): boolean {
  const ip = parseIp(address);
  // Not an IP literal at all: refuse rather than guess.
  if (!ip) return true;
  if (BLOCKED.some((range) => inCidr(ip, range))) return true;
  // The network delivers these to the IPv4 address inside, so that one is judged.
  return EMBEDDED_V4.some(
    ([range, shift]) =>
      inCidr(ip, range) &&
      BLOCKED.some((blocked) =>
        inCidr({ bits: 32, value: (ip.value >> shift) & 0xffffffffn }, blocked),
      ),
  );
}
