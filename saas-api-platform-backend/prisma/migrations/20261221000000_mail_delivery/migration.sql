-- Existing one-time actions are never enqueued retroactively.
ALTER TABLE "email_actions"
  ADD COLUMN "delivery_nonce" TEXT,
  ADD COLUMN "locale" TEXT NOT NULL DEFAULT 'vi',
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "next_send_at" TIMESTAMPTZ(6),
  ADD COLUMN "sent_at" TIMESTAMPTZ(6);
CREATE INDEX "email_actions_next_send_at_idx" ON "email_actions"("next_send_at");
