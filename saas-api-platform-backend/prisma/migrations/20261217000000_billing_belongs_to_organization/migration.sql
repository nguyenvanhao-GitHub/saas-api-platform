-- Billing, webhooks and usage alerts belong to the organization, like the
-- gateway resources whose usage they bill and report on. user_id stays as the
-- member who created the row (and who receives payment notices).
--
-- Hand-written in the order create -> backfill -> constrain, so it runs on a
-- database that already holds data.

-- 1. Nullable columns --------------------------------------------------------
ALTER TABLE "subscriptions" ADD COLUMN "organization_id" UUID;
ALTER TABLE "invoices" ADD COLUMN "organization_id" UUID;
ALTER TABLE "payment_transactions" ADD COLUMN "organization_id" UUID;
ALTER TABLE "webhook_endpoints" ADD COLUMN "organization_id" UUID;
ALTER TABLE "usage_alerts" ADD COLUMN "organization_id" UUID;

-- 2. Every user has an organization they own (normally already true) ------------
INSERT INTO "organizations" ("id", "name", "slug", "owner_id", "created_at", "updated_at", "created_by")
SELECT gen_random_uuid(),
       split_part(u."email", '@', 1) || '''s workspace',
       'org-' || left(replace(u."id"::text, '-', ''), 12),
       u."id", now(), now(), 'MIGRATION'
FROM "users" u
WHERE NOT EXISTS (
  SELECT 1 FROM "team_members" tm
  WHERE tm."user_id" = u."id" AND tm."status" = 'ACTIVE' AND tm."is_deleted" = false
)
AND NOT EXISTS (SELECT 1 FROM "organizations" o WHERE o."owner_id" = u."id" AND o."is_deleted" = false);

INSERT INTO "team_members" ("id", "organization_id", "user_id", "invited_email", "role", "status", "created_at", "updated_at")
SELECT gen_random_uuid(), o."id", o."owner_id", u."email", 'OWNER', 'ACTIVE', now(), now()
FROM "organizations" o
JOIN "users" u ON u."id" = o."owner_id"
WHERE o."created_by" = 'MIGRATION'
  AND NOT EXISTS (SELECT 1 FROM "team_members" tm WHERE tm."organization_id" = o."id" AND tm."user_id" = o."owner_id");

-- 3. Backfill: the organization the user owns (oldest first), else their oldest membership
WITH home AS (
  SELECT DISTINCT ON (tm."user_id") tm."user_id", tm."organization_id"
  FROM "team_members" tm
  JOIN "organizations" o ON o."id" = tm."organization_id"
  WHERE tm."user_id" IS NOT NULL AND tm."status" = 'ACTIVE' AND tm."is_deleted" = false AND o."is_deleted" = false
  ORDER BY tm."user_id", (tm."role" = 'OWNER') DESC, tm."created_at" ASC
)
UPDATE "subscriptions" t SET "organization_id" = home."organization_id"
FROM home WHERE home."user_id" = t."user_id";

WITH home AS (
  SELECT DISTINCT ON (tm."user_id") tm."user_id", tm."organization_id"
  FROM "team_members" tm
  JOIN "organizations" o ON o."id" = tm."organization_id"
  WHERE tm."user_id" IS NOT NULL AND tm."status" = 'ACTIVE' AND tm."is_deleted" = false AND o."is_deleted" = false
  ORDER BY tm."user_id", (tm."role" = 'OWNER') DESC, tm."created_at" ASC
)
UPDATE "invoices" t SET "organization_id" = home."organization_id"
FROM home WHERE home."user_id" = t."user_id";

WITH home AS (
  SELECT DISTINCT ON (tm."user_id") tm."user_id", tm."organization_id"
  FROM "team_members" tm
  JOIN "organizations" o ON o."id" = tm."organization_id"
  WHERE tm."user_id" IS NOT NULL AND tm."status" = 'ACTIVE' AND tm."is_deleted" = false AND o."is_deleted" = false
  ORDER BY tm."user_id", (tm."role" = 'OWNER') DESC, tm."created_at" ASC
)
UPDATE "webhook_endpoints" t SET "organization_id" = home."organization_id"
FROM home WHERE home."user_id" = t."user_id";

WITH home AS (
  SELECT DISTINCT ON (tm."user_id") tm."user_id", tm."organization_id"
  FROM "team_members" tm
  JOIN "organizations" o ON o."id" = tm."organization_id"
  WHERE tm."user_id" IS NOT NULL AND tm."status" = 'ACTIVE' AND tm."is_deleted" = false AND o."is_deleted" = false
  ORDER BY tm."user_id", (tm."role" = 'OWNER') DESC, tm."created_at" ASC
)
UPDATE "usage_alerts" t SET "organization_id" = home."organization_id"
FROM home WHERE home."user_id" = t."user_id";

-- A payment follows its invoice; one without an invoice follows its user.
UPDATE "payment_transactions" p SET "organization_id" = i."organization_id"
FROM "invoices" i WHERE p."invoice_id" = i."id";

WITH home AS (
  SELECT DISTINCT ON (tm."user_id") tm."user_id", tm."organization_id"
  FROM "team_members" tm
  JOIN "organizations" o ON o."id" = tm."organization_id"
  WHERE tm."user_id" IS NOT NULL AND tm."status" = 'ACTIVE' AND tm."is_deleted" = false AND o."is_deleted" = false
  ORDER BY tm."user_id", (tm."role" = 'OWNER') DESC, tm."created_at" ASC
)
UPDATE "payment_transactions" p SET "organization_id" = home."organization_id"
FROM home WHERE p."organization_id" IS NULL AND home."user_id" = p."user_id";

-- Two members of one organization may have subscribed to the same product:
-- keep the newest subscription per (organization, product).
DELETE FROM "subscriptions" s
USING "subscriptions" newer
WHERE s."organization_id" = newer."organization_id"
  AND s."product_id" = newer."product_id"
  AND (s."created_at", s."id") < (newer."created_at", newer."id");

-- 4. Constraints and indexes -----------------------------------------------------
ALTER TABLE "subscriptions" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "invoices" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "payment_transactions" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "webhook_endpoints" ALTER COLUMN "organization_id" SET NOT NULL;
ALTER TABLE "usage_alerts" ALTER COLUMN "organization_id" SET NOT NULL;

DROP INDEX "uq_user_product";
DROP INDEX "idx_subscriptions_user_status";
DROP INDEX "idx_invoices_user_created";
DROP INDEX "idx_payments_user_inv";
DROP INDEX "idx_webhooks_user";
DROP INDEX "idx_usage_alerts_user_id";

CREATE UNIQUE INDEX "uq_org_product" ON "subscriptions"("organization_id", "product_id");
CREATE INDEX "idx_subscriptions_org_status" ON "subscriptions"("organization_id", "status");
CREATE INDEX "idx_invoices_org_created" ON "invoices"("organization_id", "created_at" DESC);
CREATE INDEX "idx_payments_org_inv" ON "payment_transactions"("organization_id", "invoice_id");
CREATE INDEX "idx_webhooks_org" ON "webhook_endpoints"("organization_id", "status");
CREATE INDEX "idx_usage_alerts_org_id" ON "usage_alerts"("organization_id");

ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "webhook_endpoints" ADD CONSTRAINT "webhook_endpoints_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "usage_alerts" ADD CONSTRAINT "usage_alerts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
