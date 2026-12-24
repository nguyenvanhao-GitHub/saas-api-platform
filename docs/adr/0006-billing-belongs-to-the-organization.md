# ADR 0006 — Billing belongs to the organization

- Status: accepted. [ADR 0008](0008-billing-by-month-and-held-plan.md) changes how plans and
  usage are billed, and who may manage webhooks and alert rules.
- Date: 2026-12-17

## Context

Gateway resources (upstream APIs, API keys, traces) were scoped to the
organization, but subscriptions, invoices, payments, webhook endpoints and
usage alerts still belonged to the user who created them. That mixed two
tenancy models in one product:

- A viewer invited to a team saw the team's API keys but an empty invoice
  list, and could subscribe to plans on their own.
- `POST /invoices/generate` read usage from a Redis key nothing wrote
  (`telemetry:total:{userId}`), so metered invoices were always for zero
  calls, while the gateway counted the organization's traffic.
- Switching organization changed the keys and traces on screen but not the
  plan the traffic was billed to.

## Decision

The organization is the customer. Every billing record carries
`organization_id`; `user_id` stays as "the member who did it" for the audit
trail.

| Table | Scope | Uniqueness / index |
|---|---|---|
| `subscriptions` | organization | one row per `(organization_id, product_id)` |
| `invoices` | organization | `(organization_id, created_at)` |
| `payment_transactions` | organization of the invoice | `(organization_id, invoice_id)` |
| `webhook_endpoints` | organization | `(organization_id)` |
| `usage_alerts` | organization, notifying the member who created the rule | `(organization_id, id)` |

Permissions follow the existing matrix: every member can read
(`billing:read`, `webhook:read`, `usage:read`); only owners and admins change
plans and pay (`billing:manage`) or manage webhooks (`webhook:write`) and
alert rules (`alert:write`). The console hides the buttons a member cannot
use, and the API answers 403 regardless.

Usage for a metered invoice is the count of the organization's request traces
since the start of the billing month; the first 1,000 requests are included,
and invoices add 10% VAT. The same rule feeds the usage alert evaluator, which
runs every five minutes behind a Redis lock so only one instance sends a
notification, and re-arms rules when a new month starts.

## Migration

`20261217000000_billing_belongs_to_organization` runs in one transaction:

1. Add the nullable columns.
2. Give every user without a membership a personal organization (as
   registration does today).
3. Backfill each record with the user's home organization: the one they own,
   otherwise the oldest membership. Payments follow their invoice.
4. Keep the newest subscription when one organization ends up with two rows
   for the same plan.
5. Make the columns `NOT NULL`, swap the user indexes for organization
   indexes and add the foreign keys (`ON DELETE CASCADE`).

It was applied to a database holding pre-migration data (users with several
memberships, duplicate plans, payments) and to the seeded development
database; the e2e suite applies it from scratch on every run.

## Consequences

- One customer model across the gateway and billing, which is how SaaS
  products such as Stripe or Vercel bill teams.
- A member who leaves an organization no longer takes its invoices with them,
  and an organization keeps its history when the member who paid leaves.
- Personal use still works: every account gets a personal organization at
  registration.
- Rolling back means restoring a backup; the backfill choice (home
  organization) cannot be undone automatically.
