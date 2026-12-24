-- Read-only. Run with psql -X -v ON_ERROR_STOP=1 -f deploy/check-pilot.sql.
-- Checks that invoices, payments and the usage ledger agree. Only aggregate counts are
-- printed, and any mismatch fails. It also holds on a restored backup; what is still
-- under way (open usage, webhooks, transfers to review) is in check-operations.sql.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';
WITH receipts AS (
  SELECT invoice_id, organization_id,
         count(*) FILTER (WHERE status='SUCCESS') AS settled,
         sum(amount) FILTER (WHERE status='SUCCESS' AND currency='VND') AS received,
         -- Counted towards the invoice by an administrator, whatever the amount was.
         count(*) FILTER (WHERE status='APPLIED') AS applied
  FROM payment_transactions WHERE NOT is_deleted AND invoice_id IS NOT NULL
  GROUP BY invoice_id, organization_id
), checks AS (
 SELECT
  (SELECT count(*) FROM invoices i
   LEFT JOIN receipts r ON i.id=r.invoice_id AND i.organization_id=r.organization_id
   WHERE NOT i.is_deleted AND CASE WHEN i.status='PAID'
     THEN NOT (coalesce(r.applied,0)>0
       OR (coalesce(r.settled,0)=1 AND i.amount_vnd IS NOT DISTINCT FROM r.received))
     ELSE coalesce(r.settled,0)+coalesce(r.applied,0)>0 END) AS payment_mismatches,
  (SELECT count(*) FROM invoices i WHERE NOT i.is_deleted AND i.period_start IS NOT NULL AND (
    i.period_end IS NULL OR i.period_end <= i.period_start OR i.amount_vnd IS NULL
    OR i.amount_vnd IS DISTINCT FROM round(i.amount * (i.breakdown->>'rate')::numeric)
    OR i.amount IS DISTINCT FROM (
      SELECT round(sum((item->>'subtotal')::numeric - coalesce((item->>'discount')::numeric,0)) * (1 + (i.breakdown->>'vat')::numeric),2)
      FROM jsonb_array_elements(i.breakdown->'items') AS line(item)
    )
  )) AS amount_mismatches,
  (SELECT count(*) FROM payment_transactions t WHERE NOT t.is_deleted
    AND t.status IN ('SUCCESS','DUPLICATE_PAYMENT','APPLIED') AND NOT EXISTS (
    SELECT 1 FROM invoices i WHERE i.id=t.invoice_id AND i.organization_id=t.organization_id AND NOT i.is_deleted
  )) AS unmatched_transfers,
  (SELECT count(*) FROM invoices i WHERE i.period_start IS NOT NULL AND NOT i.is_deleted
    AND i.status<>'CANCELLED' AND (i.breakdown->>'requests')::bigint IS DISTINCT FROM (
     SELECT count(*) FROM usage_events u WHERE u."organizationId"=i.organization_id AND u.state='DELIVERED'
       AND u."occurredAt">=i.period_start AND u."occurredAt"<i.period_end
    )) AS usage_mismatches
)
SELECT *, payment_mismatches+amount_mismatches+unmatched_transfers+usage_mismatches=0 AS healthy FROM checks
\gset
\echo payment_mismatches=:payment_mismatches amount_mismatches=:amount_mismatches unmatched_transfers=:unmatched_transfers usage_mismatches=:usage_mismatches
COMMIT;
\if :healthy
  \echo Pilot reconciliation passed
\else
  \echo Review required before release
  SELECT 1/0;
\endif
