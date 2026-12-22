# ADR 0004 — Gateway data plane

- Status: accepted
- Date: 2026-12-16

## Context

The previous "gateway" never called an upstream: `POST /gateway/execute`
returned hard-coded JSON, rate limiting was a fixed per-minute counter, API keys
were stored in plaintext and nothing was tenant-scoped.

## Decisions

### Routing
`ANY /gw/{organizationSlug}/{apiSlug}/{path}` is proxied to the upstream API the
organization registered. The route lives outside `/api/v1` (it is the
customer's API, not ours) and is excluded from the JSON body parser so request
bodies are streamed to the upstream untouched.

### Request pipeline
route lookup → IP firewall (platform + organization rules) → API key → token
bucket → path normalisation → endpoint policy → response cache → circuit
breaker → upstream call → PII masking / caching or plain streaming.
Every rejection carries a stable `code` (`API_KEY_INVALID`, `RATE_LIMITED`,
`UPSTREAM_TIMEOUT`, `UPSTREAM_CIRCUIT_OPEN`...).

### Endpoint policies and masking
When several policies match, the narrowest path wins, then the one that names the
method; between equals, the one that masks. The path comes first so that a rule
for everything (`GET /**`) cannot switch off masking on the endpoints it was turned
on for. Paths are compared without regard to case, for the same reason.
A sensitive field that holds an object or a list has every value inside it hidden.
A response that cannot be inspected (binary, invalid JSON, over 1 MB) is refused
with 502 rather than passed on unmasked.

### Rate limiting: token bucket in a Redis Lua script
- Token bucket instead of a fixed window: bursts up to the limit are allowed,
  the average rate is enforced, and there is no window boundary where a client
  can send twice the limit.
- Lua because "read tokens → compute → write tokens" must be atomic across
  gateway instances. A unit test fires 100 concurrent requests at a limit of
  10 against a real Redis and asserts exactly 10 pass.
- The clock is Redis `TIME`, so instances with drifting clocks agree.
- The pure TypeScript `takeToken()` is the reference implementation and the
  fallback when Redis is unavailable.

### API keys
Generated with 192 bits of randomness, shown once, stored as SHA-256. A slow
hash (bcrypt) is unnecessary for random secrets and would cost ~100 ms per
proxied request. Lookup is a unique-index hit on the hash. The migration
converted existing plaintext keys to hashes in SQL, so no customer was locked out.

### Hot-path configuration cache
Route, key, firewall rules and policies are cached in Redis for 30 s,
including negative results (so floods of bad keys do not reach PostgreSQL), and
evicted explicitly on every change. Revoking a key takes effect immediately.

### Failure handling
- Per-API timeout → 504. Connection failure → 502.
- Circuit breaker per API (5 consecutive failures → open 30 s → one probe). A call that
  fails because the client broke off or stopped sending its body does not count, or one
  client could open the circuit for everybody.
  State is per process: it protects the upstream from a pile-up, it does not
  need global coordination.

### SSRF
Upstream URLs are validated on save (scheme, credentials, every resolved IP)
and again at connect time by a custom DNS lookup in the undici agent, which
defeats DNS rebinding. Docker-internal hosts are allowed only through an
explicit allow-list (`OUTBOUND_ALLOW_PRIVATE_HOSTS`).

### Recording
Traces (PostgreSQL), raw events (MongoDB, TTL 30 days) and live events
(Socket.IO room of the organization) are written after the response, never on
the request path. Moving this to a BullMQ worker is planned for phase 3.
On shutdown the process first answers the calls under way, then waits for these
writes, and only then closes Redis and PostgreSQL, so that a deploy does not lose
billable calls.

## Consequences
- Gateway overhead is a handful of Redis round trips per request.
- Circuit state and the local token-bucket fallback are per instance.
