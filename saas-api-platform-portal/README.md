# SaaS API Platform — portal (Next.js)

Public site of the platform: landing page, pricing with a live price estimator,
developer docs and the status page. The signed-in console stays in Angular
(`../saas-api-platform-frontend`); this app has no session of its own.

Every page exists in Vietnamese, English, Japanese, Korean and Simplified
Chinese under `/{lang}` (`vi`, `en`, `ja`, `ko`, `zh`).

| Route | Rendering | Data |
|---|---|---|
| `/{lang}` | Static | — |
| `/{lang}/pricing` | Prerendered, plans cached for 1 h per language | `GET /products`; the estimator posts through a Server Action to `POST /billing/quote` |
| `/{lang}/docs`, `/{lang}/docs/[slug]` | Static (`generateStaticParams`), metadata per page | Content in `src/content/docs` |
| `/{lang}/status` | Regenerated at most every 60 s | `GET /public/status` |
| any path without a language | Redirect (`src/proxy.ts`) | `NEXT_LOCALE` cookie, then `Accept-Language`, then `vi` |
| `/sitemap.xml`, `/robots.txt` | Static | — |

## How it is built

- **Next.js 16 App Router with Cache Components.** Data functions in
  `src/lib/api/public.ts` use `'use cache'` with `cacheLife`. A failed fetch
  returns a result instead of throwing and is cached for seconds only, so a
  build without the API (Docker, CI) never freezes an error into a page.
- **Typed API contract.** `src/lib/api/schema.d.ts` is generated from
  `../contracts/openapi.json` (`npm run gen:api`), which the backend exports
  with `npm run openapi:export`. CI fails if either file is stale, so a change
  to an API response breaks the build instead of the page.
- **Server Action instead of browser calls.** The estimator form
  (`useActionState`) calls `estimateQuote` on the portal's server, which
  validates the input with zod and forwards the client IP for rate limiting.
  The browser never talks to the API, so no CORS setup is needed.
- **Server Components by default.** Client code is limited to the estimator
  form, the active navigation link, the language menu and the error boundary.
- **Languages.** Texts are JSON dictionaries in `src/i18n/dictionaries`, loaded
  only on the server; client components receive the texts they need as props.
  Each page declares hreflang alternates and the sitemap lists every language.
  Tests fail when a dictionary misses a key or a placeholder
  ([ADR 0007](../docs/adr/0007-five-languages.md)).

## Run locally

Requires Node.js 24 (Vitest 5 and jsdom 31 need it) and the backend on :3000.

```bash
cp .env.example .env.local
npm ci
npm run dev            # http://localhost:3001
```

## Checks

```bash
npm run lint && npm run format:check && npm run typecheck
npm test               # Vitest + React Testing Library
npm run build          # works without the API running
```

Tests cover the estimator form against a fake action (success, coupon not
applied, field errors, API error), the zod schema, the status board, and the
cache lifetimes the data layer chooses on success and failure.
