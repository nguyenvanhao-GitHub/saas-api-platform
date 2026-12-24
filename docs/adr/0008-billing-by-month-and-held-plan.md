# ADR 0008 — Bill closed months by the plan that was held

- Status: accepted for the pilot. Prices, taxes and the legal form of the invoice
  still need approval before anyone is charged.
- Date: 2026-12-24
- Changes part of [ADR 0006](0006-billing-belongs-to-the-organization.md)

## Context

An organization could hold several plans, and usage went to the first metered one. The
price was read from the catalogue when the invoice was made, so editing a plan changed
what earlier buyers paid. Buying, cancelling and buying again reused one row, and the
history of the month was lost. Usage was counted from request traces, which are deleted
after 30 days.

## Decision

- **One plan at a time.** Buying another plan switches: the old subscription ends and the
  new one starts in the same transaction. Each purchase is a row of its own.
- **The terms belong to the subscription.** Price, type, rate limit and coupon are copied
  when the plan is bought. The catalogue only concerns later buyers.
- **A period is a closed UTC month.** Each plan pays its base price for the share of the
  month it was held. The 1,000 included calls and the price tiers count once per month,
  whichever plans were held. A fixed-amount coupon is reduced by the same share.
- **Usage comes from `usage_events`**, written before a 2xx answer is sent and marked when
  it was delivered. Calls whose delivery was never confirmed are closed after 15 minutes
  and not billed. An invoice waits while such calls are open.
- **One calculation** (`domain/period-billing.ts`) serves the invoice, the running month on
  the console, the usage alerts and the operator's review.
- **One invoice per organization and month**, enforced by the database. With
  `INVOICING_ENABLED` the backend issues them from 20 minutes after the month ends and
  tries again every hour. A cancelled invoice is not issued again by itself.
- **Money is never dropped.** A transfer that matches no unpaid invoice is stored for an
  administrator, who assigns it to an invoice or records the refund.

## Consequences

- Changing plans several times in a month costs the same as holding each for its time.
- Switching to a cheaper plan takes effect at once; nothing is paid back separately,
  because the month is billed after it ends.
- Members with the role `DEVELOPER` may manage webhooks and alert rules. ADR 0006
  reserved both for owners and administrators.
- A suspended organization keeps its plan and is still billed for it.
