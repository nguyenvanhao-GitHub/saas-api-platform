# SaaS API Platform — multi-tenant API gateway with billing and support

<p align="left">
  <img src="https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white" alt="Node.js 22" />
  <img src="https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white" alt="NestJS 10" />
  <img src="https://img.shields.io/badge/Angular-21-DD0031?logo=angular&logoColor=white" alt="Angular 21" />
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/PostgreSQL-16%20%2B%20Prisma-4169E1?logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white" alt="Redis" />
  <img src="https://img.shields.io/badge/MongoDB-7-47A248?logo=mongodb&logoColor=white" alt="MongoDB" />
  <img src="https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white" alt="Docker" />
</p>

[![CI/CD](https://github.com/nguyenvanhao-GitHub/saas-api-platform/actions/workflows/ci-cd.yml/badge.svg?branch=main)](https://github.com/nguyenvanhao-GitHub/saas-api-platform/actions/workflows/ci-cd.yml)

A team registers its own backend APIs, issues API keys to its customers, and lets the
platform sit in front of those APIs: it authenticates every call, enforces per-key rate
limits, masks personal data in responses, caches GET requests, records traces, and bills
for usage. Each team works inside its own **organization**, with roles for its members.

**Local pilot** · [How to run](#run-it) · [Progress and release gates](docs/PRODUCTION_READINESS.md) · [Test and recovery guide](docs/PILOT_RUNBOOK.md) · [Login, Gmail and MFA](docs/EMAIL_AND_ACCESS.md)

![Console: calling the gateway from the playground, then reading the request's trace](docs/images/console-demo.gif)

## Highlights

1. **A real gateway data plane, measured.** Routing, IP firewall, hashed API keys, a token
   bucket in a single Redis Lua script, response cache, circuit breaker, streaming proxy and
   PII masking. Of 300 requests fired by 30 parallel clients, a key limited to 100/min
   admits exactly 100.
   The [historical load test](loadtest/README.md) predates the synchronous usage ledger.
   Re-run it on staging before sizing the service.
2. **Security decided case by case, not bolted on.** Keys stored as SHA-256 and shown
   once; short access JWTs with refresh-token rotation and reuse detection; tenant
   isolation tested against IDOR; SSRF checks at save time and again at connect time
   (DNS rebinding); constant-time signature checks on payment callbacks; idempotent
   settlement under concurrent deliveries ([ADR 0003](docs/adr/0003-security-baseline.md)).
3. **Tested at three levels, all in CI.** 531 backend unit tests (77.8% line coverage, CI
   threshold 65%), 89 integration tests against real PostgreSQL and Redis that also check
   every answer they get against the OpenAPI document, and a Playwright suite that signs
   up, puts an API behind the gateway, calls it and finds that request in the traces, on
   the full Docker Compose stack and on a phone-sized screen. The console and the portal
   compile against types generated from that document, and CI fails when they drift.
4. **Five languages end to end.** Vietnamese, English, Japanese, Korean and Simplified
   Chinese: the API answers errors, validation messages and notifications in the
   `Accept-Language` of the request, the console switches without a reload, and the portal
   serves each language under its own URL with hreflang for search engines
   ([ADR 0007](docs/adr/0007-five-languages.md)).

| Playground | Request trace |
|---|---|
| ![Playground](docs/images/console-playground.png) | ![Trace waterfall](docs/images/console-tracing.png) |
| **Dashboard** | **Public pricing page (Next.js)** |
| ![Dashboard](docs/images/console-dashboard.png) | ![Pricing](docs/images/portal-pricing.png) |

## Architecture

```mermaid
flowchart LR
  user([Team member]) -->|HTTPS| proxy
  client([API consumer]) -->|"/gw/{org}/{api}/* + X-API-KEY"| proxy
  visitor([Visitor]) -->|HTTPS| proxy

  subgraph host[Docker Compose]
    proxy[Caddy or nginx]
    console[Angular 21 console]
    portal[Next.js 16 portal]
    api[NestJS API and gateway]
    upstream[Sample upstream]
    pg[(PostgreSQL)]
    redis[(Redis)]
    mongo[(MongoDB)]
  end

  proxy -->|"/"| console
  proxy -->|public site| portal
  proxy -->|/api, /gw, /socket.io| api
  portal -->|typed client from OpenAPI| api
  api -->|proxied calls| upstream
  api --> pg
  api -->|rate limit, cache, sessions| redis
  api -->|request telemetry| mongo
  api -.->|signed webhooks| receiver([Customer webhook endpoint])
```

## How a request flows

```text
client ──► GET /gw/acme/fx-rates/rates   X-API-KEY: sk_live_…
              │
              ▼  NestJS gateway (data plane)
   1. resolve org "acme" + API "fx-rates"      (Redis cache, 30 s, evicted on change)
   2. IP firewall (org rules + platform rules, CIDR)
   3. API key: SHA-256 lookup, scope, IP allow-list, expiry
   4. token buckets per key+API and active organization plan (Lua in Redis)
   5. GET cache hit?  → skip to 9, X-Cache: HIT
   6. circuit breaker open? → 503
   7. stream to upstream (undici), per-API timeout → 504
   8. mask PII if an endpoint policy says so
   9. reserve an event for 2xx responses before sending, then record delivery or abort
              │
              ▼  after the response is sent
   trace in PostgreSQL · telemetry in MongoDB · live event over Socket.IO
```

Design notes for each choice are in [`docs/adr/`](docs/adr/):
[layering](docs/adr/0001-modular-monolith-and-layering.md),
[migrations](docs/adr/0002-prisma-migrations-and-driver-adapter.md),
[security baseline](docs/adr/0003-security-baseline.md),
[gateway data plane](docs/adr/0004-gateway-data-plane.md),
[Next.js portal and API contract](docs/adr/0005-nextjs-portal-and-api-contract.md),
[billing belongs to the organization](docs/adr/0006-billing-belongs-to-the-organization.md),
[five languages](docs/adr/0007-five-languages.md),
[billing by month and held plan](docs/adr/0008-billing-by-month-and-held-plan.md).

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
- Optional [sign-in with GitHub and Google](docs/EMAIL_AND_ACCESS.md) (authorization code flow with PKCE), joined to an existing account only when both sides verified the address, never for platform admins
- One-time invitations, email (Gmail, any SMTP server or a local mailbox) for verification and password reset, audited membership changes
- Owners rename an organization and hand it over; members leave it; platform admins suspend one, and the gateway refuses its calls at once
- Wrong passwords and codes are limited per address and per account
- Platform admins search accounts and lock or unlock them; a lock ends every session at once
- What people should not miss (invoices, payments, usage alerts, tickets, failed webhooks) is also emailed, in the language the person last used
- [Administrator TOTP and email setup](docs/EMAIL_AND_ACCESS.md) with mandatory platform admin MFA in production

**Billing** (`src/modules/billing`) supports fixed, metered and tiered plans, coupons, VAT
and PDF/CSV export. An organization has one plan at a time and can switch or cancel it. The
price, type, rate limit and coupon it was bought with stay with the subscription, so a change
in the catalogue only concerns later buyers. An invoice covers a closed UTC month, never the
running one: each plan is charged for the time it was held, the included calls count once, and
usage and FX are frozen. Only delivered 2xx responses count, including cache hits; calls whose
delivery was never confirmed are closed after 15 minutes and not billed. The console shows the
running month with the same calculation. With `INVOICING_ENABLED` the invoices of a month are
issued by themselves.
Signed payment callbacks and idempotent settlement are tested locally. A transfer that matches
no invoice is kept for an administrator to decide on. Production payments are disabled.

**Support** (`src/modules/support`): tickets with SLA deadlines by priority and a strict status
workflow. The owner and administrators of an organization see all of its tickets; a reply from
the customer takes a ticket up again, and time spent waiting for them does not count.

**Observability** (`src/modules/observability`): request traces with a timing waterfall and
filters, p95 latency and error rates per API, MongoDB telemetry with z-score latency anomaly
detection, usage alert rules evaluated every five minutes (one notification per rule per month,
behind a Redis lock), notifications in real time. Every night, request traces and webhook logs
older than `LOG_RETENTION_DAYS` (30) and notifications older than `NOTIFICATION_RETENTION_DAYS`
(90) are deleted; usage events, invoices and audit logs are kept.

**Webhooks** (`src/modules/webhooks`): signed deliveries for invoices, subscriptions and usage
alerts from a transactional outbox, eight attempts in about 21 hours, then a notice to the
owner. An endpoint can be paused and edited, and everything that was not delivered can be sent
again. The signing secret is shown once, encrypted in the database and can be rotated.

**Console** (Angular 21, signals): upstream APIs, API keys, endpoint policies, IP firewall,
playground that calls the gateway with an API key, live logs, team management with an
organization switcher. Buttons, routes and the menu follow the member's permissions; the longer
explanation of a page opens from the ⓘ next to its title. Pages are grouped
by domain under `features/`, platform admins also see every customer's plans and invoices, API
shapes come from the generated OpenAPI types, texts live in `core/i18n/{vi,en,ja,ko,zh}.json`
(loaded on demand, sent to the API as `Accept-Language`), numbers and dates follow the chosen
language, and below the `md` breakpoint the menu becomes a drawer.

**Portal** (Next.js 16, App Router): the public site, with landing, pricing with a live
estimator (Server Action → billing engine), developer docs, a status page regenerated every 60
seconds and drafts of the terms and the privacy notice, in five languages under `/{lang}`
(`proxy.ts` sends visitors to theirs). It calls the API through types generated from
`contracts/openapi.json`, which CI keeps in sync with the backend. See [`saas-api-platform-portal/`](saas-api-platform-portal/).

`services/sample-upstream` is a small plain Express service (routers, an async handler, error
middleware; FX rates, CRM customers, a "lab" API with slow and failing endpoints) so the
gateway can be tried end to end without external services. Supertest covers it in CI.

## Run it

**Local pilot only.** See the [verified roadmap](docs/PRODUCTION_READINESS.md)
and [test runbook](docs/PILOT_RUNBOOK.md) for the migration, usage policy,
local mailbox, recovery checks and outstanding release gates.

### Docker Compose

```bash
docker compose up -d --build --wait                   # the backend applies migrations on start
docker compose exec backend npm run prisma:seed:prod  # demo data; prints a demo API key once
```

- Console: http://localhost
- Portal: http://localhost:3001
- API: http://localhost/api/v1 · Swagger: http://localhost/docs
- Gateway: http://localhost/gw/acme/fx-rates/rates

[VPS deployment notes](docs/deploy-vps.md) describe the single-host template. Keep deployment disabled during the local pilot.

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
curl -i "http://localhost:3000/gw/acme/lab/slow?ms=3000" -H "X-API-KEY: $KEY"  # 504 after the API's timeout
```

### Demo accounts (from the seed)

| Email | Password | Role |
|---|---|---|
| `admin@saas-platform.com` | `Admin@123456` | platform admin |
| `dev@saas-platform.com` | `Dev@123456` | owner of the `acme` organization |
| `viewer@saas-platform.com` | `Viewer@123456` | viewer in `acme` (read-only) |

These accounts are for isolated local development. The seed refuses production mode.

## Tests and quality gates

Run each package block from the repository root. The HTTP suite truncates its dedicated test database. Use the disposable services below and clear any inherited E2E overrides first.

```bash
docker compose -f docker-compose.test.yml up -d --wait
cd saas-api-platform-backend
export REDIS_PORT=16379
npm run lint && npm run format:check && npm run typecheck
npm run test:cov    # 531 unit tests, CI fails under 65% line coverage
npm run test:e2e    # 89 integration tests against real PostgreSQL + Redis and a stub upstream

cd saas-api-platform-frontend && npm run lint && npm test   # console: 248 Jest tests
cd saas-api-platform-portal && npm run lint && npm test     # portal: 148 Vitest tests
cd services/sample-upstream && npm test                     # Express: 14 Supertest tests
node --test deploy/*.test.mjs                               # release, backup and proxy scripts

cd e2e              # browser tests against a running stack (docker compose up first)
npm ci && npx playwright install chromium && npx playwright test
```

| Level | What it covers |
|---|---|
| Unit (Jest) | every stage and error code of the proxy pipeline, circuit breaker states, trace timing split, payment settlement (idempotency, races, underpayment), pricing and coupons, login and refresh rotation, SLA rules, permission guards, RFC 7807 errors, SSRF guard, language negotiation and catalogs with the same keys and placeholders |
| HTTP (Jest + Supertest) | registration and refresh rotation, sign-in with GitHub and Google with their answers simulated, tenant isolation (IDOR), permission matrix, the proxy end to end (429, cache, PII masking, 504, 503, IP block 403), organization billing and roles, usage alerts, payment callbacks, webhook delivery and secret rotation, responses against the OpenAPI document (ajv), errors and notifications in the request's language |
| Console (Jest) | one shared token refresh, sessions kept on network or server errors, the token never sent to the gateway, route guards, plan prices and cancellation, reloading a page for another organization, the status page and badge while the API is down, every page while its data is loading or could not be loaded, one request for a double click, dialogs with the keyboard, the live connection after the server closed it, translations complete in all five languages, `Accept-Language` on API calls, menu by permission, phone drawer |
| Portal (Vitest) | language negotiation and redirect, dictionary and docs parity, the quote estimator, validation and status board in several languages |
| Browser (Playwright) | password recovery and link cleanup, administrator OTP prompt, mobile auth layout, sign up, add an upstream API, create a key shown once, call the gateway, find that request in the traces; access control on the console; an administrator locking an account and reading customers' invoices; buying a plan with a coupon and cancelling it; switching organization; the status page while the API is down; the drawer and page width on a phone; switching the console to Japanese and reading an API error in it |
| Load (k6) | cache hits, calls through the upstream, rate-limit accuracy under concurrency ([results](loadtest/README.md)) |

The portal has its own checks (`npm run lint`, `typecheck`, `test` with Vitest and React
Testing Library, `build`). CI (`.github/workflows/ci-cd.yml`) runs all of the above except the
load test, checks that migrations match the Prisma schema and that the OpenAPI contract and the
generated types of the portal and the console are current, that the production console
bundle carries no admin or owner demo password, that no dependency has a high or critical
advisory nobody reviewed (`deploy/check-dependencies.mjs`), validates the production compose
file and Caddyfile, and runs the Playwright suite on the full Docker Compose stack. From `main`
it can also build and publish the images and deploy them to the VPS; both are off until enabled. Commits follow Conventional Commits (enforced by commitlint + husky).

## Repository layout

```text
saas-api-platform/
├── saas-api-platform-backend/     NestJS modular monolith, Prisma migrations, Jest + Supertest
│   └── src/modules/{identity,gateway,billing,support,observability,webhooks,health}
├── saas-api-platform-frontend/    Angular 21 console, Tailwind CSS (compiled at build time)
├── saas-api-platform-portal/      Next.js 16 public site: landing, pricing, docs, status
├── contracts/openapi.json         API contract exported by the backend; portal and console types are generated from it
├── services/sample-upstream/      Express demo upstream
├── e2e/                           Playwright browser tests
├── loadtest/                      k6 load test and reference results
├── nginx/default.conf             Reverse proxy for local Docker Compose
├── deploy/                        VPS: Caddy, settings, release, backup, restore check and monitoring scripts
├── docs/adr/                      Architecture decision records
├── docs/deploy-vps.md             Deployment template and backups
├── docker-compose.yml             Local stack
└── docker-compose.prod.yml        VPS stack behind Caddy with HTTPS
```

## Roadmap

See [phase progress and release criteria](docs/PRODUCTION_READINESS.md). Remaining work includes the following.

- Staging with real services: email, payment partner, off-site backups and a restore rehearsal
- Legal review of the terms and the privacy notice
- OpenTelemetry export and Grafana dashboards
