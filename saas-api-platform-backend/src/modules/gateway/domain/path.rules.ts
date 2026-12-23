export class InvalidPathError extends Error {
  constructor(readonly reason: 'encoding' | 'characters' | 'traversal') {
    super(`Invalid path: ${reason}`);
  }
}

/**
 * Normalises the part of the URL after `/gw/{org}/{api}` before it is appended
 * to the upstream base URL. Rejects traversal (`..`) and collapses `//` so a
 * caller can never escape the base path or smuggle another host in. Everything else
 * reaches the upstream as it was sent: an encoded slash inside a segment and a slash
 * at the end are part of the address for many servers.
 */
export function normalizeProxyPath(raw = ''): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    throw new InvalidPathError('encoding');
  }
  if (decoded.includes('\\') || decoded.includes('\0')) {
    throw new InvalidPathError('characters');
  }
  if (decoded.split('/').some((segment) => segment === '..' || segment === '.')) {
    throw new InvalidPathError('traversal');
  }
  const segments = raw
    .split('/')
    .filter(Boolean)
    // `;` is encoded too: some servers cut "/customers;x/1" down to "/customers/1",
    // which would get past a masking rule for /customers.
    .map((segment) => segment.replace(/[^\w.~!$&'()*+,=:@%-]+/g, encodeURIComponent));
  return `/${segments.join('/')}${segments.length && raw.endsWith('/') ? '/' : ''}`;
}

/** Joins base URL + normalised path + query string, keeping the base host. */
export function buildUpstreamUrl(baseUrl: string, path: string, search: string): URL {
  const url = new URL(baseUrl);
  const basePath = url.pathname.replace(/\/+$/, '');
  url.pathname = `${basePath}${path === '/' ? '' : path}` || '/';
  url.search = search.startsWith('?') ? search : search ? `?${search}` : '';
  url.hash = '';
  return url;
}

/**
 * Glob match on path segments: `*` = exactly one segment, `**` = the rest.
 * Letter case is ignored: many servers answer /Customers/1 like /customers/1, and
 * changing the case must not be a way around masking.
 */
export function matchesPathPattern(pattern: string, path: string): boolean {
  const p = pattern.toLowerCase().split('/').filter(Boolean);
  const s = path.toLowerCase().split('/').filter(Boolean);
  for (let i = 0; i < p.length; i++) {
    if (p[i] === '**') return true;
    if (i >= s.length) return false;
    if (p[i] !== '*' && p[i] !== s[i]) return false;
  }
  return p.length === s.length;
}

export interface PolicyLike {
  endpointPath: string;
  httpMethod: string;
  isActive: boolean;
  isPiiMaskingEnabled?: boolean;
}

/**
 * Compares segment by segment: a fixed name is narrower than `*`, and `*` than `**`.
 * A pattern that ends where the other goes on with `**` is the narrower one.
 */
function comparePatterns(a: string, b: string): number {
  const rank = (segment?: string) => (segment === '**' ? 0 : segment === '*' ? 1 : 2);
  const x = a.split('/').filter(Boolean);
  const y = b.split('/').filter(Boolean);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const difference = rank(y[i]) - rank(x[i]);
    if (difference) return difference;
  }
  return 0;
}

/**
 * The policy written for the narrowest path wins, then the one naming the method.
 * The path comes first so that a rule for everything ("GET /**") cannot switch off
 * masking on the endpoints it was turned on for. Between equals, masking stays on.
 *
 * `path` is a normalised one, still encoded. Servers disagree on whether `%2F` separates
 * segments, so it is read both ways and the reading that masks wins.
 */
export function pickPolicy<T extends PolicyLike>(
  policies: T[],
  method: string,
  path: string,
): T | null {
  const literal = narrowest(policies, method, decode(path.replace(/%2f/gi, '%252F')));
  if (literal?.isPiiMaskingEnabled || !/%2f/i.test(path)) return literal;
  const separated = narrowest(policies, method, decode(path));
  return separated?.isPiiMaskingEnabled ? separated : literal;
}

function decode(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function narrowest<T extends PolicyLike>(policies: T[], method: string, path: string): T | null {
  const candidates = policies.filter(
    (policy) =>
      policy.isActive &&
      (policy.httpMethod === '*' || policy.httpMethod === method) &&
      matchesPathPattern(policy.endpointPath, path),
  );
  candidates.sort(
    (a, b) =>
      comparePatterns(a.endpointPath, b.endpointPath) ||
      Number(b.httpMethod !== '*') - Number(a.httpMethod !== '*') ||
      Number(b.isPiiMaskingEnabled ?? false) - Number(a.isPiiMaskingEnabled ?? false),
  );
  return candidates[0] ?? null;
}
