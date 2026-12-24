-- The language a person last used, for emails: they are written outside any request.
ALTER TABLE "users" ADD COLUMN "locale" VARCHAR(8) NOT NULL DEFAULT 'vi';

-- Email copy of an in-app notification. "email_next_at" is set while one is due, so
-- the notifications that already exist are not sent.
ALTER TABLE "notifications"
  ADD COLUMN "email_next_at" TIMESTAMPTZ(6),
  ADD COLUMN "email_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "emailed_at" TIMESTAMPTZ(6);

CREATE INDEX "idx_notifications_email_due" ON "notifications"("email_next_at");
