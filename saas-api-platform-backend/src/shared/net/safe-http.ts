import { lookup as dnsLookup, LookupAddress } from 'dns';
import { promises as dns } from 'dns';
import { LookupFunction } from 'net';
import { Agent } from 'undici';
import { isPrivateIp } from './ip-ranges';
import { t } from '../i18n/translate';

export class UnsafeDestinationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeDestinationError';
  }
}

export interface DestinationPolicy {
  /** Hostnames allowed to resolve to private addresses (e.g. a docker-compose service). */
  allowPrivateHosts: ReadonlySet<string>;
  /** Allow plain http:// (development only). */
  allowHttp: boolean;
}

export function parseHostList(raw: string | undefined): Set<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Validates a user-supplied URL before it is stored (webhook target, upstream
 * base URL). Checks scheme, credentials and every address the host resolves to.
 */
export async function assertSafeUrl(raw: string, policy: DestinationPolicy): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new UnsafeDestinationError(t('net.invalid_url'));
  }
  const host = url.hostname.toLowerCase();
  // Hosts the operator listed (services on the internal Docker network) are
  // trusted, and usually speak plain HTTP even in production.
  const trusted = policy.allowPrivateHosts.has(host);
  const allowedSchemes = policy.allowHttp || trusted ? ['https:', 'http:'] : ['https:'];
  if (!allowedSchemes.includes(url.protocol)) {
    throw new UnsafeDestinationError(
      t('net.scheme_not_allowed', { schemes: allowedSchemes.join(', ') }),
    );
  }
  if (url.username || url.password) {
    throw new UnsafeDestinationError(t('net.credentials_in_url'));
  }
  if (trusted) return url;

  let addresses: LookupAddress[];
  try {
    addresses = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new UnsafeDestinationError(t('net.dns_failed', { host }));
  }
  if (addresses.length === 0 || addresses.some((a) => isPrivateIp(a.address))) {
    throw new UnsafeDestinationError(t('net.private_address'));
  }
  return url;
}

/**
 * undici Agent that re-checks the resolved IP at connect time. Validating the
 * URL once at save time is not enough: a hostile DNS server can answer with a
 * public IP during validation and 127.0.0.1 a second later (DNS rebinding).
 */
export function createSafeAgent(policy: DestinationPolicy, options: Agent.Options = {}): Agent {
  return new Agent({
    ...options,
    connect: {
      ...(options.connect as object),
      lookup: ((
        hostname: string,
        lookupOptions: { all?: boolean },
        callback: (...args: unknown[]) => void,
      ) => {
        dnsLookup(hostname, { all: true, verbatim: true }, (err, addresses) => {
          if (err) return callback(err);
          const trusted = policy.allowPrivateHosts.has(hostname.toLowerCase());
          if (!trusted && addresses.some((a) => isPrivateIp(a.address))) {
            return callback(new UnsafeDestinationError(`Blocked private address for ${hostname}`));
          }
          if (lookupOptions?.all) return callback(null, addresses);
          return callback(null, addresses[0].address, addresses[0].family);
        });
      }) as unknown as LookupFunction,
    },
  });
}
