-- An administrator can stop the API traffic of an organization, with a reason it can read.
ALTER TABLE "organizations"
  ADD COLUMN "suspended_at" TIMESTAMPTZ(6),
  ADD COLUMN "suspended_reason" VARCHAR(255);

-- Alerts of people who left would still be evaluated and sent to them.
UPDATE "usage_alerts" a SET "is_deleted" = true
WHERE NOT a."is_deleted" AND NOT EXISTS (
  SELECT 1 FROM "team_members" m
  WHERE m."organization_id" = a."organization_id" AND m."user_id" = a."user_id"
    AND m."status" = 'ACTIVE' AND NOT m."is_deleted"
);

-- The nightly clean-up deletes by age, and the audit pages list by it.
CREATE INDEX "idx_notifications_created" ON "notifications" ("created_at");
CREATE INDEX "idx_webhook_delivery_logs_created" ON "webhook_delivery_logs" ("created_at");
CREATE INDEX "idx_audit_created" ON "audit_logs" ("created_at" DESC);
