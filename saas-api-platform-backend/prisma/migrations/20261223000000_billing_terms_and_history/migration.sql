-- A plan keeps the terms it was bought at: editing a product in the catalogue used to
-- change the price of months that had already ended.
ALTER TABLE "subscriptions"
  ADD COLUMN "base_price" DECIMAL(12,2),
  ADD COLUMN "plan_type" VARCHAR(32),
  ADD COLUMN "rate_limit_per_minute" INTEGER;

-- The terms of today are the best known for plans bought earlier.
UPDATE "subscriptions" s
SET "base_price" = p."base_price",
    "plan_type" = p."plan_type",
    "rate_limit_per_minute" = p."rate_limit_per_minute"
FROM "api_products" p WHERE p."id" = s."product_id";

ALTER TABLE "subscriptions"
  ALTER COLUMN "base_price" SET NOT NULL,
  ALTER COLUMN "plan_type" SET NOT NULL,
  ALTER COLUMN "rate_limit_per_minute" SET NOT NULL;

-- One row per purchase instead of one per plan, so that buying a plan again does not
-- erase the time it was held before. Only one of them can be active.
DROP INDEX "uq_org_product";
CREATE UNIQUE INDEX "uq_subscriptions_active" ON "subscriptions" ("organization_id", "product_id")
  WHERE "status" = 'ACTIVE' AND NOT "is_deleted";

-- A cancelled invoice makes room for a corrected one.
DROP INDEX "uq_invoice_org_period";
CREATE UNIQUE INDEX "uq_invoice_org_period" ON "invoices" ("organization_id", "period_start")
  WHERE "status" <> 'CANCELLED';

-- The code of a removed product or coupon can be used again.
DROP INDEX "api_products_code_key";
CREATE UNIQUE INDEX "api_products_code_key" ON "api_products" ("code") WHERE NOT "is_deleted";
DROP INDEX "coupons_code_key";
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons" ("code") WHERE NOT "is_deleted";

-- Transfers are in VND: ten digits before the point end at 10 billion.
ALTER TABLE "payment_transactions" ALTER COLUMN "amount" TYPE DECIMAL(18,2);

-- A transfer that names no known invoice is kept for review; it has no customer yet.
ALTER TABLE "payment_transactions"
  ALTER COLUMN "organization_id" DROP NOT NULL,
  ALTER COLUMN "user_id" DROP NOT NULL;

ALTER TABLE "invoices" ADD COLUMN "cancel_reason" VARCHAR(255);
