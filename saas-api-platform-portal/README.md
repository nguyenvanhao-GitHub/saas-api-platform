# SaaS API Platform — portal (Next.js)

Public site of the platform: landing page, pricing with a live price estimator,
developer docs and the status page. The signed-in console stays in Angular
(`../saas-api-platform-frontend`); this app has no session of its own.

Every page exists in Vietnamese, English, Japanese, Korean and Simplified
Chinese under `/{lang}` (`vi`, `en`, `ja`, `ko`, `zh`).

| Route                                 | Rendering                                                     | Data                                                                                  |
| ------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `/{lang}`                             | Static                                                        | —                                                                                     |
| `/{lang}/pricing`                     | Prerendered, plans cached for 1 h per language                | `GET /products`; the estimator posts through a Server Action to `POST /billing/quote` |
| `/{lang}/docs`, `/{lang}/docs/[slug]` | Static (`generateStaticParams`), metadata per page            | Content in `src/content/docs`                                                         |
| `/{lang}/status`                      | Regenerated at most every 60 s; an open page refreshes itself | `GET /public/status`                                                                  |
| `/{lang}/terms`, `/{lang}/privacy`    | Static, drafts with `noindex`                                 | Content in `src/content/legal`                                                        |
| `/{lang}/opengraph-image`             | Static, the picture of a shared link                          | —                                                                                     |
| any path without a language           | Redirect (`src/proxy.ts`)                                     | `NEXT_LOCALE` cookie, then `Accept-Language`, then `vi`                               |
| an unknown path under `/{lang}`       | 404 in that language (`[lang]/not-found.tsx`)                 | —                                                                                     |
| `/sitemap.xml`, `/robots.txt`         | Static                                                        | —                                                                                     |

## How it is built

- **Next.js 16 App Router with Cache Components.** Data functions in
  `src/lib/api/public.ts` use `'use cache'` with `cacheLife`. A failed fetch
  returns a result instead of throwing and is cached for seconds only, so a
  build without the API (Docker, CI) never freezes an error into a page. A call
  to the API may take 5 s; after that the page shows its error text.
- **Typed API contract.** `src/lib/api/schema.d.ts` is generated from
  `../contracts/openapi.json` (`npm run gen:api`), which the backend exports
  with `npm run openapi:export`. CI fails if either file is stale, so a change
  to an API response breaks the build instead of the page.
- **Server Action instead of browser calls.** The estimator form
  (`useActionState`) calls `estimateQuote` on the portal's server, which
  validates the input with zod and forwards the client IP for rate limiting.
  The browser never talks to the API, so no CORS setup is needed.
- **Server Components by default.** Client code is limited to the estimator
  form, the active navigation link, the language menu, the refresh of the
  status page and the error boundary.
- **Links to the console carry the choice.** `consoleLink()` in
  `src/lib/config.ts` builds `/register?plan=<code>&lang=<lang>`.
- **Code samples are files.** `src/content/docs/samples/*.mjs` is shown on the
  docs pages (imported as text with `?raw`) and run by the tests.
- **Security headers** for every page are in `next.config.ts`. In production
  Caddy sets the same names and its values win.
- **Languages.** Texts are JSON dictionaries in `src/i18n/dictionaries`, loaded
  only on the server; client components receive the texts they need as props.
  Each page declares hreflang alternates and the sitemap lists every language.
  Tests fail when a dictionary misses a key or a placeholder
  ([ADR 0007](../docs/adr/0007-five-languages.md)).

## Terms and privacy policy

Both are **drafts**: every page says so, search engines are told to skip them,
and the sitemap leaves them out. Before they take effect:

1. A lawyer reviews the Vietnamese version, which prevails, and the open points
   in it: operator, address, hosting company, liability, applicable law.
2. Bring the other four languages in line with it and set `LEGAL_UPDATED` in
   `src/content/legal/index.ts`.
3. Remove the note in `src/components/legal-page.tsx` and `robots` in
   `legalMetadata()`, and add both paths to `src/app/sitemap.ts`.

The privacy policy lists what the code stores and for how long. Whoever changes
what is stored, a retention time, a cookie or an outside service changes the
policy too.

## Settings

All `NEXT_PUBLIC_*` values are fixed at build time; the `Dockerfile` takes them
as build arguments.

| Variable                             | Meaning                                                                                                                                                                           |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `API_BASE_URL`                       | Where the portal's server reaches the API                                                                                                                                         |
| `NEXT_PUBLIC_CONSOLE_URL`            | Address of the console, for sign-in and sign-up links                                                                                                                             |
| `NEXT_PUBLIC_GATEWAY_ORIGIN`         | Address of the gateway in docs and samples                                                                                                                                        |
| `NEXT_PUBLIC_SITE_URL`               | Address of this site, for metadata and the sitemap                                                                                                                                |
| `NEXT_PUBLIC_PROMO_CODE`             | Optional. Coupon offered on the pricing page; it must exist on the API                                                                                                            |
| `NEXT_PUBLIC_SUPPORT_EMAIL`          | Optional. Address in the footer, on the error page and in the legal pages                                                                                                         |
| `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Optional, a secret for the build only: 32 random bytes in base64. With the same key in every build, a pricing page opened before a release can still ask for an estimate after it |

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
applied, field errors, API error, no answer), how each language writes numbers,
the status board, and the cache lifetimes and time limit of the data layer.
Content tests compare the docs with the error codes, limits, headers and events
of the backend in all five languages, run the code samples, and check that both
legal pages have the same parts in every language.

Browser tests of this site are in `../e2e/tests/portal.spec.ts`. They need the
running stack; `E2E_PORTAL_URL` names the site (default `http://localhost:3001`).
