-- Read-only. Run with psql -X -v ON_ERROR_STOP=1 -f deploy/check-operations.sql.
-- Work that waits for somebody on the running system. Only aggregate counts are printed,
-- and anything open fails. On a restored backup these counts say nothing: calls and
-- webhooks that were under way during the dump stay open there.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';
WITH checks AS (
 SELECT
  -- The reconciler closes a call after 15 minutes; it runs every five.
  (SELECT count(*) FROM usage_events WHERE state='PENDING' AND "occurredAt"<now()-interval '25 minutes') AS stale_usage,
  (SELECT count(*) FROM webhook_outbox WHERE "sentAt" IS NULL AND attempts>=5) AS failed_webhooks,
  (SELECT count(*) FROM payment_transactions WHERE NOT is_deleted
    AND status IN ('DUPLICATE_PAYMENT','REVIEW_REQUIRED')) AS transfers_to_review
)
SELECT *, stale_usage+failed_webhooks+transfers_to_review=0 AS healthy FROM checks
\gset
\echo stale_usage=:stale_usage failed_webhooks=:failed_webhooks transfers_to_review=:transfers_to_review
COMMIT;
\if :healthy
  \echo Nothing is waiting
\else
  \echo Work is waiting, see docs/PILOT_RUNBOOK.md
  SELECT 1/0;
\endif
