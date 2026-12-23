-- Room for an encrypted signing secret (see src/shared/utils/secret-box.ts).
ALTER TABLE "webhook_endpoints" ALTER COLUMN "secret_key" TYPE VARCHAR(255);

-- When an event happened (sent to the receiver) and when sending was given up.
ALTER TABLE "webhook_outbox"
  ADD COLUMN "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "failedAt" TIMESTAMPTZ(6);

UPDATE "webhook_outbox" SET "createdAt" = coalesce("sentAt", "nextAttempt");
UPDATE "webhook_outbox" SET "failedAt" = "nextAttempt" WHERE "sentAt" IS NULL AND "attempts" >= 5;

-- Nobody can receive, see or replay events of an endpoint that was deleted.
DELETE FROM "webhook_outbox" o USING "webhook_endpoints" e
WHERE e."id" = o."endpointId" AND e."is_deleted" AND o."sentAt" IS NULL;

CREATE INDEX "webhook_outbox_endpointId_failedAt_idx" ON "webhook_outbox" ("endpointId", "failedAt");
