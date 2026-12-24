-- AlterTable
ALTER TABLE "users" ADD COLUMN     "session_version" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "verified_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "amount_vnd" DECIMAL(18,0),
ADD COLUMN     "breakdown" JSONB,
ADD COLUMN     "period_end" TIMESTAMPTZ(6),
ADD COLUMN     "period_start" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "email_actions" (
    "digest" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "memberId" UUID,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "email_actions_pkey" PRIMARY KEY ("digest")
);

-- CreateTable
CREATE TABLE "usage_events" (
    "requestId" TEXT NOT NULL,
    "organizationId" UUID NOT NULL,
    "upstreamApiId" UUID NOT NULL,
    "occurredAt" TIMESTAMPTZ(6) NOT NULL,
    "httpStatus" INTEGER NOT NULL,
    "cached" BOOLEAN NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "usage_events_pkey" PRIMARY KEY ("requestId")
);

-- CreateTable
CREATE TABLE "webhook_outbox" (
    "id" UUID NOT NULL,
    "endpointId" UUID NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttempt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMPTZ(6),

    CONSTRAINT "webhook_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_actions_email_purpose_idx" ON "email_actions"("email", "purpose");

-- CreateIndex
CREATE INDEX "usage_events_organizationId_state_occurredAt_idx" ON "usage_events"("organizationId", "state", "occurredAt");

-- CreateIndex
CREATE INDEX "webhook_outbox_sentAt_nextAttempt_idx" ON "webhook_outbox"("sentAt", "nextAttempt");

-- CreateIndex
CREATE UNIQUE INDEX "uq_invoice_org_period" ON "invoices"("organization_id", "period_start");
