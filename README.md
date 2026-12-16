# SaaS API Platform — multi-tenant API gateway with billing and support

<p align="left">
  <img src="https://img.shields.io/badge/Node.js-20-339933?logo=nodedotjs&logoColor=white" alt="Node.js 20" />
  <img src="https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white" alt="NestJS 10" />
  <img src="https://img.shields.io/badge/Angular-18-DD0031?logo=angular&logoColor=white" alt="Angular 18" />
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/PostgreSQL-16%20%2B%20Prisma-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white" alt="Redis" />
  <img src="https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker" />
</p>

A team registers its own backend APIs, issues API keys to its customers, and lets the
platform sit in front of those APIs: it authenticates every call, enforces per-key rate
limits, masks personal data in responses, caches GET requests, records traces, and bills
for usage. Each team works inside its own **organization**, with roles for its members.

## How a request flows

```text
client ──► GET /gw/acme/fx-rates/rates   X-API-KEY: sk_live_…
              │
              ▼  NestJS gateway (data plane)
   1. resolve org "acme" + API "fx-rates"      (Redis cache, 30 s, evicted on change)
   2. IP firewall (org rules + platform rules, CIDR)
   3. API key: SHA-256 lookup, scope, IP allow-list, expiry
   4. token bucket per key+API                  (atomic Lua script in Redis)
   5. GET cache hit?  → return, X-Cache: HIT
   6. circuit breaker open? → 503
   7. stream to upstream (undici), per-API timeout → 504
   8. mask PII if an endpoint policy says so
              │
              ▼  after the response is sent
   trace in PostgreSQL · telemetry in MongoDB · live event over Socket.IO
```

Design notes for each choice are in [`docs/adr/`](docs/adr/):
[layering](docs/adr/0001-modular-monolith-and-layering.md),
[migrations](docs/adr/0002-prisma-migrations-and-driver-adapter.md),
[security baseline](docs/adr/0003-security-baseline.md),
[gateway data plane](docs/adr/0004-gateway-data-plane.md),
[Next.js portal and API contract](docs/adr/0005-nextjs-portal-and-api-contract.md).

## What is in it

**Gateway** (`src/modules/gateway`)
- Reverse proxy at `ANY /gw/{orgSlug}/{apiSlug}/*` with streaming bodies (no JSON parsing on this path)
- API keys stored only as SHA-256 hashes; the full key is shown once at creation
- Token-bucket rate limiting in Redis (Lua), `X-RateLimit-*` and `Retry-After` headers
- Per-API timeout, GET cache, circuit breaker, PII masking by endpoint pattern (`/customers/**`)
- SSRF protection: upstream URLs that resolve to private or link-local addresses are refused, checked again at connect time

**Identity and tenancy** (`src/modules/identity`)
- Organizations with roles `OWNER / ADMIN / DEVELOPER / SUPPORT / VIEWER` and a permission matrix
- 15-minute access JWT, opaque refresh token in an httpOnly cookie, rotation with reuse detection
- Invitations, role changes and member removal, all audited

**Billing** (`src/modules/billing`): fixed / metered / tiered pricing, coupons, VAT,
VietQR payment with signed callback and idempotent settlement, PDF and CSV invoices.

**Support** (`src/modules/support`): tickets with SLA deadlines by priority and a strict status workflow.

**Observability** (`src/modules/observability`): request traces with a timing waterfall,
p95 latency and error rates per API, MongoDB telemetry with z-score latency anomaly detection,
alerts and notifications in real time.

**Console** (Angular 18, signals): upstream APIs, API keys, endpoint policies, IP firewall,
playground that calls the gateway with an API key, live logs, team management with an
organization switcher. Buttons and routes follow the member's permissions.

**Portal** (Next.js 16, App Router): the public site, with landing, pricing with a live
estimator (Server Action → billing engine), developer docs and a status page regenerated
every 60 seconds. It calls the API through types generated from `contracts/openapi.json`,
which CI keeps in sync with the backend. See [`saas-api-platform-portal/`](saas-api-platform-portal/).

`services/sample-upstream` is a small Express service (FX rates, CRM customers, a "lab" API
with slow and failing endpoints) so the gateway can be tried end to end without external services.

## Run it

### Docker Compose

```bash
docker compose up -d --build
docker compose exec backend npx prisma migrate deploy
docker compose exec backend npm run prisma:seed     # prints a demo API key once
```

- Console: http://localhost
- Portal: http://localhost:3001
- API: http://localhost/api/v1 · Swagger: http://localhost/docs
- Gateway: http://localhost/gw/acme/fx-rates/rates

### Local development

```bash
# Backend (PostgreSQL, Redis and MongoDB running locally)
cd saas-api-platform-backend
cp .env.example .env
npm ci && npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run start:dev

# Sample upstream used by the seeded APIs
cd services/sample-upstream && npm ci && npm run dev

# Console
cd saas-api-platform-frontend && npm ci && npm start

# Portal (Node.js 24)
cd saas-api-platform-portal && cp .env.example .env.local && npm ci && npm run dev
```

### Try the gateway

```bash
KEY=sk_live_...   # printed by the seed, or create one on the API keys page

curl -i http://localhost:3000/gw/acme/fx-rates/rates -H "X-API-KEY: $KEY"
curl -i http://localhost:3000/gw/acme/crm/customers/1 -H "X-API-KEY: $KEY"   # email/phone masked
curl -i http://localhost:3000/gw/acme/lab/slow?ms=3000 -H "X-API-KEY: $KEY"  # 504 after the API's timeout
```

### Demo accounts (from the seed)

| Email | Password | Role |
|---|---|---|
| `admin@saas-platform.com` | `Admin@123456` | platform admin |
| `dev@saas-platform.com` | `Dev@123456` | owner of the `acme` organization |
| `viewer@saas-platform.com` | `Viewer@123456` | viewer in `acme` (read-only) |

## Tests and quality gates

```bash
cd saas-api-platform-backend
npm run lint && npm run format:check && npm run typecheck
npm test            # unit tests: domain rules, token bucket under concurrency, SSRF guard
npm run test:e2e    # HTTP tests against real PostgreSQL + Redis and a stub upstream
```

The portal has its own checks (`npm run lint`, `typecheck`, `test` with Vitest and React
Testing Library, `build`). The e2e suite covers registration and refresh-token rotation, tenant isolation, the
proxy pipeline (auth, rate limit 429, cache, PII masking, timeout 504, circuit breaker 503,
IP block 403) and payment callbacks. CI (`.github/workflows/ci-cd.yml`) runs all of the
above, checks that migrations match the Prisma schema, and builds both apps.
Commits follow Conventional Commits (enforced by commitlint + husky).

## Repository layout

```text
saas-api-platform/
├── saas-api-platform-backend/     NestJS modular monolith, Prisma migrations, Jest + Supertest
│   └── src/modules/{identity,gateway,billing,support,observability,webhooks,health}
├── saas-api-platform-frontend/    Angular 18 console, Tailwind CSS (compiled at build time)
├── saas-api-platform-portal/      Next.js 16 public site: landing, pricing, docs, status
├── contracts/openapi.json         API contract exported by the backend, used by the portal
├── services/sample-upstream/      Express demo upstream
├── nginx/default.conf             Reverse proxy: /, /api, /gw, /socket.io
├── docs/adr/                      Architecture decision records
└── docker-compose.yml
```

## Roadmap

- Move the Angular console to the generated API types
- OpenTelemetry export and Grafana dashboards
- Deployment to a cloud provider with a public demo
