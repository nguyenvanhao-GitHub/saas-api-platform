# ADR 0001 — Modular monolith with pragmatic layering

- Status: accepted
- Date: 2026-12-15

## Context

The backend grew as 24 flat controllers, most of them calling `PrismaService`
directly. Only `support-tickets` and `billing-engine` followed Clean
Architecture. The codebase was hard to navigate and impossible to reason about
as a whole.

## Decision

1. Keep a single deployable NestJS app (modular monolith), split into seven
   feature modules: `identity`, `gateway`, `observability`, `billing`,
   `support`, `webhooks`, `health`. Cross-cutting infrastructure lives in
   `src/shared`.
2. Inside a module, code is layered `domain → application → infrastructure →
   presentation`.
3. **Ports and repositories only where they pay for themselves**: modules with
   real business rules or swappable infrastructure (`support`, `gateway`) get
   explicit ports. Plain CRUD modules use an application service that talks to
   Prisma directly; wrapping each Prisma call in a pass-through repository would
   add files without adding a seam anyone needs.
4. The non-negotiable rules are enforced by ESLint (`no-restricted-imports`) in CI:
   - `presentation/**` must not import `infrastructure/**` or `PrismaService`.
   - `domain/**` must not import NestJS, Prisma or other layers.

## Consequences

- Controllers are thin and testable; business rules (`*.rules.ts`) are pure
  functions with unit tests.
- A module can later be extracted into its own service because its only
  public surface is what its `*.module.ts` exports.
- CRUD modules are slightly less "pure" than full Clean Architecture; this is a
  deliberate trade-off for a codebase maintained by one developer.
