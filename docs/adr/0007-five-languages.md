# ADR 0007 — Five languages: API messages, console and portal

- Status: accepted
- Date: 2026-12-17

## Context

The product was Vietnamese only, with an English toggle in part of the console.
Texts were spread across controllers, guards, DTO decorators, Angular templates and
React components, so adding a language meant searching the code for strings.
Many Vietnamese software companies build for clients in Japan, Korea and China, so
the target set is Vietnamese (default), English, Japanese, Korean and Simplified
Chinese.

Three surfaces show text, and each gets it differently:

- the **API** writes `detail` in RFC 7807 errors, validation messages and stored
  notifications, read by the console and by customers' own clients;
- the **console** (Angular SPA) has its own labels and also shows API messages;
- the **portal** (Next.js) is public and indexed, so each language needs its own URL.

## Decision

### API: `Accept-Language`, typed catalogs, keys stored instead of text

- `RequestContextMiddleware` resolves the locale from `Accept-Language` (q weights,
  primary subtag, so `zh-TW` → `zh`; anything unknown → `vi`) and keeps it in the
  `AsyncLocalStorage` request context. Responses outside `/gw/` carry
  `Content-Language` and `Vary: Accept-Language`.
- Messages live in `src/shared/i18n/messages/{vi,en,ja,ko,zh}.ts`. `vi` defines the
  keys; the others are typed `Record<MessageKey, string>`, so a missing key fails
  compilation. `t(key, params)` interpolates `{name}` placeholders.
- class-validator messages are functions (`message: () => t('auth.password_rule')`),
  evaluated when validation runs, so they follow the request's language.
- Notifications store `message_key` and `params` (JSON) next to the rendered text and
  are rendered again in the reader's language when listed. Rows written before the
  migration have no key and are shown as stored.
- Gateway (`/gw/`) errors are translated too, but `code` stays the contract: clients
  must branch on `code`, never on `detail`.
- The OpenAPI document declares `Accept-Language` as a global parameter with the five
  values, so the generated types and Swagger show it.

### Console: lazy dictionaries and one interceptor

- `TranslationService` keeps the language in a signal, picks it from storage, then
  `navigator.languages`, then `vi`, and loads each JSON dictionary on demand (only the
  chosen language is downloaded).
- `languageInterceptor` adds `Accept-Language` to every API call, so messages from the
  backend arrive in the same language as the screen.
- `LocalizedDatePipe` (`appDate`) replaces Angular's `date` pipe so dates follow the
  language and not the build locale.
- A unit test fails when a key used in code is missing from a dictionary, when the five
  dictionaries do not have the same keys and placeholders, or when Vietnamese text is
  left in a component.

### Portal: `/[lang]` routes and a proxy

- Every page lives under `app/[lang]`, prerendered for the five languages
  (`generateStaticParams` in the root layout). `proxy.ts` redirects paths without a
  language to the visitor's: the `NEXT_LOCALE` cookie set by the language menu, then
  `Accept-Language`, then `vi`.
- Dictionaries are JSON files loaded only on the server (`server-only`), so client
  bundles carry only the texts each client component receives as props. The error
  boundary, a client component, keeps a five-entry inline map.
- Each page declares a canonical URL and hreflang alternates (plus `x-default`), and
  the sitemap lists every language. `<html lang>` and the Open Graph locale follow the
  route.
- Developer docs are written once per language (`content/docs/bodies/{lang}.tsx`) with
  titles in one typed map; a test checks every internal link stays in its language.
- Data fetched for a page is requested, and cached, with the page's language, so API
  messages match the page and each language gets its own `'use cache'` entry.

## Consequences

- Adding a language is a dictionary per surface plus one entry in each locale list;
  compilation and the parity tests show what is missing.
- Data from the database is not translated: plan names and descriptions, tier labels
  in quotes and service names on the status page stay as stored. Translating them
  would need per-language columns or a translation table.
- class-validator's built-in messages for checks without a custom message (for example
  `isEmail` on a field without `message`) are still English.
- The Japanese, Korean and Chinese texts are machine-assisted translations and should
  be reviewed by native speakers before real customers see them.
- The console stores the choice per browser, not per user account. Storing it on the
  user would let e-mails and notifications follow it too; left for later.
