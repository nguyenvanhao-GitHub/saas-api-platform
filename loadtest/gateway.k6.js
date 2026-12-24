// Load test for the gateway data plane.
//
//   k6 run -e BASE_URL=https://app.example.com -e ORG=load-test -e API=fx-rates \
//          -e API_KEY=sk_live_... loadtest/gateway.k6.js
//
// or without installing k6:
//   docker run --rm -i --network host -e BASE_URL=... -e API_KEY=... grafana/k6 run - < loadtest/gateway.k6.js
//
// The key's limit must be high enough for the test (create one with
// rateLimitPerMinute 100000 in the console), and so must the API's and the one of the
// organization's plan. The seeded organization has 600 per minute, see README.md.
// Set RATE_LIMITED_KEY to a key with a small limit to also check that the
// token bucket lets exactly that many requests through.
import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const BASE = (__ENV.BASE_URL || 'http://localhost').replace(/\/$/, '');
const ORG = __ENV.ORG || 'acme';
const API = __ENV.API || 'fx-rates';
const KEY = __ENV.API_KEY;
const RATE_LIMITED_KEY = __ENV.RATE_LIMITED_KEY;
const DURATION = __ENV.DURATION || '30s';
const VUS = Number(__ENV.VUS || 50);

const url = `${BASE}/gw/${ORG}/${API}/rates`;
const allowed = new Counter('rate_limit_allowed');
const rejected = new Counter('rate_limit_rejected');

const scenarios = {
  // Same URL every time: served from the gateway's Redis cache after the first call.
  cache_hit: {
    executor: 'constant-vus',
    vus: VUS,
    duration: DURATION,
    exec: 'cacheHit',
    tags: { path: 'cache_hit' },
  },
  // A unique query string per request: every call goes through to the upstream.
  upstream: {
    executor: 'constant-vus',
    vus: VUS,
    duration: DURATION,
    startTime: DURATION,
    exec: 'upstream',
    tags: { path: 'upstream' },
  },
};
if (RATE_LIMITED_KEY) {
  scenarios.rate_limit = {
    executor: 'shared-iterations',
    vus: 20,
    iterations: 300,
    startTime: `${parseInt(DURATION, 10) * 2 + 2}s`,
    exec: 'rateLimit',
    tags: { path: 'rate_limit' },
  };
}

export const options = {
  scenarios,
  thresholds: {
    'http_req_duration{path:cache_hit}': ['p(95)<100'],
    'http_req_duration{path:upstream}': ['p(95)<250'],
    'checks{path:cache_hit}': ['rate>0.99'],
    'checks{path:upstream}': ['rate>0.99'],
  },
};

export function setup() {
  if (!KEY) throw new Error('Set API_KEY to a key with a high rate limit');
}

const headers = { headers: { 'X-API-KEY': KEY } };

export function cacheHit() {
  const res = http.get(url, headers);
  check(res, { 'status is 200': (r) => r.status === 200 });
}

export function upstream() {
  const res = http.get(`${url}?n=${__VU}-${__ITER}`, headers);
  check(res, {
    'status is 200': (r) => r.status === 200,
    'not from cache': (r) => r.headers['X-Cache'] !== 'HIT',
  });
}

export function rateLimit() {
  const res = http.get(`${url}?rl=${__ITER}`, {
    headers: { 'X-API-KEY': RATE_LIMITED_KEY },
  });
  if (res.status === 200) allowed.add(1);
  else if (res.status === 429) rejected.add(1);
  check(res, {
    'only 200 or 429': (r) => r.status === 200 || r.status === 429,
  });
}
