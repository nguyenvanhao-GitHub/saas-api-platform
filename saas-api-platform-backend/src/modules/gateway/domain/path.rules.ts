export class InvalidPathError extends Error {}

/**
 * Normalises the part of the URL after `/gw/{org}/{api}` before it is appended
 * to the upstream base URL. Rejects traversal (`..`) and collapses `//` so a
 * caller can never escape the base path or smuggle another host in.
 */
export function normalizeProxyPath(raw: string | undefined): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw ?? '');
  } catch {
    throw new InvalidPathError('Malformed URL encoding');
  }
  if (decoded.includes('\\') || decoded.includes('\0')) {
    throw new InvalidPathError('Invalid characters in path');
  }
  const segments = decoded.split('/').filter((segment) => segment.length > 0);
  if (segments.some((segment) => segment === '..' || segment === '.')) {
    throw new InvalidPathError('Path traversal is not allowed');
  }
  return `/${segments.map(encodeURIComponent).join('/')}`;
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

/** Glob match on path segments: `*` = exactly one segment, `**` = the rest. */
export function matchesPathPattern(pattern: string, path: string): boolean {
  const p = pattern.split('/').filter(Boolean);
  const s = path.split('/').filter(Boolean);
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
}

/** Most specific active policy wins: exact method beats `*`, longer pattern beats shorter. */
export function pickPolicy<T extends PolicyLike>(
  policies: T[],
  method: string,
  path: string,
): T | null {
  const candidates = policies.filter(
    (policy) =>
      policy.isActive &&
      (policy.httpMethod === '*' || policy.httpMethod === method) &&
      matchesPathPattern(policy.endpointPath, path),
  );
  candidates.sort((a, b) => {
    const methodScore = Number(b.httpMethod !== '*') - Number(a.httpMethod !== '*');
    return methodScore || b.endpointPath.length - a.endpointPath.length;
  });
  return candidates[0] ?? null;
}
