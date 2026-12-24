-- Notifications keep a catalog key and its parameters so the API can render
-- them in the language of whoever reads them (Accept-Language). Existing rows
-- have no key and keep showing their stored Vietnamese text.
ALTER TABLE "notifications" ADD COLUMN "message_key" VARCHAR(64);
ALTER TABLE "notifications" ADD COLUMN "params" JSONB;
