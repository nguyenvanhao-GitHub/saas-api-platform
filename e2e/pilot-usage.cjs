// Run via local-stack.cjs --usage. No external URL, existing key or organization.
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const origin = 'http://127.0.0.1:15420';
module.exports = async function usageCheck() {
  let token;
  async function api(route, data) {
    const res = await fetch(origin + '/api/v1/' + route, {
      method: data ? 'POST' : 'GET',
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(10000),
    });
    assert.ok(res.ok, route + ' returned ' + res.status);
    return (await res.json()).data;
  }
  const session = await api('auth/register', {
    email: randomUUID() + '@example.test',
    password: 'Q7' + randomUUID(),
    fullName: 'Local Usage Test',
  });
  token = session.accessToken;
  await api('upstream-apis', {
    name: 'Pilot',
    slug: 'pilot',
    baseUrl: 'http://127.0.0.1:15421/fx',
    cacheTtlSeconds: 300,
    rateLimitPerMinute: 1000,
  });
  const { apiKey } = await api('api-keys', { keyName: 'Pilot', rateLimitPerMinute: 1000 });
  const url = origin + '/gw/' + session.organization.slug + '/pilot/rates';
  async function sample(query, cache) {
    const start = performance.now();
    const res = await fetch(url + query, {
      headers: { 'X-API-KEY': apiKey },
      signal: AbortSignal.timeout(10000),
    });
    await res.arrayBuffer();
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-cache'), cache);
    return performance.now() - start;
  }
  await sample('', 'MISS');
  for (const mode of ['HIT', 'MISS']) {
    const timings = [];
    for (let batch = 0; batch < 20; batch++) {
      timings.push(
        ...(await Promise.all(
          Array.from({ length: 5 }, (_, i) =>
            sample(mode === 'MISS' ? '?n=' + (batch * 5 + i) : '', mode),
          ),
        )),
      );
    }
    timings.sort((a, b) => a - b);
    console.log(
      JSON.stringify({
        mode,
        count: timings.length,
        p95: Math.round(timings[94]),
        p99: Math.round(timings[98]),
      }),
    );
  }
  let rows;
  for (let i = 0; i < 50; i++) {
    rows = await api('invoices/usage/daily');
    if (rows.reduce((n, r) => n + r.delivered, 0) === 201) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(
    rows.reduce((n, r) => n + r.delivered, 0),
    201,
  );
  assert.equal(
    rows.reduce((n, r) => n + r.cached, 0),
    100,
  );
  assert.equal(
    rows.reduce((n, r) => n + r.pending, 0),
    0,
  );
  console.log('Ledger matches all 201 deliveries including 100 cache hits.');
};
