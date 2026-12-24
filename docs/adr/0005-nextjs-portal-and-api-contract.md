# ADR 0005 — Next.js portal and a generated API contract

- Status: accepted
- Date: 2026-12-16

## Context

The public pages (landing, pricing, docs, status) lived inside the Angular
console. They need fast first loads, per-page metadata for search engines and
no sign-in, which a client-rendered SPA does poorly. Separately, the console
had drifted from the API: the status page compared against `'OPERATIONAL'`
while the API returns `'ALL_SYSTEMS_OPERATIONAL'`, so it always showed a
degraded banner, and the product list returned `basePrice` as a number on the
first call but as a string once served from the Redis cache.

## Decisions

### A separate Next.js app for public pages
`saas-api-platform-portal/` uses the App Router with Cache Components. The
Angular console is kept for everything behind a login; rewriting it would cost
weeks and add nothing for users.

### Caching with `'use cache'` and explicit lifetimes
- Plans: `cacheLife('hours')`. Status: revalidate every 60 s (ISR).
- A failed fetch returns `{ ok: false }` and calls `cacheLife('seconds')`.
  Such entries are excluded from prerendering, so building without the API
  (Docker image, CI) produces pages that fetch on the first request instead of
  pages that show an error until the next revalidation.

### Server Action for the price estimator
The form posts to a Server Action that validates with zod and calls
`POST /billing/quote` from the portal's server. The browser never calls the
API, so no CORS entry is needed. The client IP is forwarded in
`X-Forwarded-For` so the API's per-IP rate limit applies to each visitor, not
to the portal as a whole.

### One OpenAPI document as the contract
- Public endpoints declare their response schema (`@ApiOkEnvelope(...)`).
- `npm run openapi:export` writes `contracts/openapi.json` using Nest's preview
  mode: controllers are resolved for their metadata, no database is needed.
- The portal generates `schema.d.ts` from it with `openapi-typescript` and
  calls the API through `openapi-fetch`, so paths, bodies and responses are
  type-checked.
- CI regenerates both files and fails on any difference.

## Consequences

- Two frontends to maintain, sharing colours and wording but not components.
- The Angular console generates its types from the same document. Every operation
  describes its answer, and the integration tests check real answers against it.
- Vitest 5 requires Node.js 24, so the portal's image and CI job use Node 24
  while the backend and the sample upstream use Node 22.
