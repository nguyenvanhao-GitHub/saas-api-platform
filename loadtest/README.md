# Gateway load test

[`gateway.k6.js`](gateway.k6.js) measures the data plane (`/gw/...`) in three scenarios:

| Scenario | What it does | What it shows |
|---|---|---|
| `cache_hit` | the same GET over and over | gateway overhead when Redis serves the response |
| `upstream` | a unique query string per request | the full path: key check, rate limit, proxy to the upstream, trace |
| `rate_limit` | 300 requests on a key limited to 100 per minute; only with `RATE_LIMITED_KEY` | the token bucket lets exactly the limit through, even under concurrency |

## Run it

Three limits apply at once: the one of the key, the one of the API, and the one of the plan,
which all calls of the organization share. All three must be higher than the load, or most
answers are `429`. The seeded organization `acme` has the Growth plan with 600 calls per
minute, which one second of this test uses up, and a later change of the product does not change
a plan that was already bought. So:

1. Create an organization of its own and leave it without a plan.
2. Add an API that answers `GET /rates`, such as the sample upstream, with a high limit and a
   cache time.
3. Create a key with `rateLimitPerMinute` 100000, and one with 100 for the last scenario.

```bash
# Without RATE_LIMITED_KEY the last scenario is left out.
k6 run \
  -e BASE_URL=https://app.example.com -e ORG=load-test -e API=fx-rates \
  -e API_KEY=sk_live_... \
  -e RATE_LIMITED_KEY=sk_live_... \
  loadtest/gateway.k6.js

# without installing k6
docker run --rm -i --network host \
  -e BASE_URL=http://localhost -e ORG=load-test -e API=fx-rates -e API_KEY=sk_live_... \
  grafana/k6 run - < loadtest/gateway.k6.js
```

`VUS` (default 50) and `DURATION` (default 30s per scenario) are adjustable. The run fails
if p95 goes above 100 ms on cache hits or 250 ms through the upstream, or if more than 1%
of requests fail.

## Reference results

Measured on 2026-12-17 on a 2 vCPU / no-GPU development container, with **everything on
the same machine**: the load generator, the API (`NODE_ENV=production`), PostgreSQL (one
trace row written per request), Redis, MongoDB not running, and the sample upstream. The
load generator was [autocannon](https://github.com/mcollina/autocannon) with the same
scenarios, because k6 was not available there. Treat these numbers as a floor; run k6
against your VPS for real ones.

| Scenario | Concurrency | Throughput | p50 | p97.5 | p99 | Errors |
|---|---|---|---|---|---|---|
| Cache hit | 10 connections | ~925 req/s | 10 ms | 16 ms | 18 ms | 0 |
| Cache hit | 50 connections | ~1,000 req/s | 45 ms | 95 ms | 124 ms | 0 |
| Through the upstream | 50 connections | ~830 req/s | 55 ms | 98 ms | 116 ms | 0 |

Rate limit: 300 requests from 30 parallel clients on a key limited to 100 per minute gave
**exactly 100 × `200` and 200 × `429`** in 0.45 s. The check and the decrement happen in
one Lua script inside Redis, so concurrent requests cannot both take the last token.

At 50 connections the latency is mostly queueing: throughput stays flat from 10 to 50
connections, so the CPU (shared with every other process) is the limit, not the gateway's
design.
