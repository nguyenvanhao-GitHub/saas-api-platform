# ADR 0002 — Committed Prisma migrations and the `pg` driver adapter

- Status: accepted
- Date: 2026-12-15

## Context

The schema was applied with `prisma db push`. There was no migration history,
so nobody could tell what changed between releases, and production schema
changes were applied blindly at container start.

## Decision

1. Schema changes are versioned SQL files in `prisma/migrations`, applied with
   `prisma migrate deploy` (container start, CI, deploy script). `db push` is no
   longer used anywhere.
2. Generated migrations are **reviewed and edited** when Prisma's diff would
   lose data. Example: converting `users.role` from `VARCHAR` to the `UserRole`
   enum. `prisma migrate diff` proposed `DROP COLUMN role; ADD COLUMN role`,
   which would reset every user to the default role. Migration
   `20261215010000_enums_and_cleanup` uses `ALTER COLUMN ... TYPE ... USING CASE`
   to map `ROLE_ADMIN → ADMIN` and everything else to `USER` in place.
3. CI fails if `schema.prisma` and the migration folder disagree
   (`prisma migrate diff --from-migrations ... --exit-code`).
4. Prisma Client runs on the Rust-free `client` engine with
   `@prisma/adapter-pg`. No native query-engine binary is downloaded or shipped,
   and the connection pool is a normal `pg` pool sized by `DATABASE_POOL_SIZE`.

## Consequences

- Every schema change is reviewable in a pull request.
- Raw SQL must cast PostgreSQL types the adapter cannot deserialize (e.g.
  `name` → `text`).
