-- When a plan was cancelled, and the coupon it was bought with.
-- Invoices used updated_at as the cancellation date, so any later edit of a
-- cancelled plan (even cancelling it again) made it billable once more.
ALTER TABLE "subscriptions"
  ADD COLUMN "cancelled_at" TIMESTAMPTZ(6),
  ADD COLUMN "coupon_code" VARCHAR(32),
  ADD COLUMN "coupon_discount_type" VARCHAR(16),
  ADD COLUMN "coupon_discount_value" DECIMAL(12,2);

-- The last edit is the best date known for plans that are already cancelled.
UPDATE "subscriptions" SET "cancelled_at" = "updated_at" WHERE "status" = 'CANCELLED';
