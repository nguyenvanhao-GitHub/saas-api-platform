-- Multi-tenancy, real upstream APIs and hashed API keys.
--
-- Hand-edited version of the Prisma diff: the generated script would have
-- added NOT NULL columns to non-empty tables (fails) and dropped the plaintext
-- keys before anything could be derived from them (locks every customer out).
-- Order below: create -> backfill -> constrain -> drop.

-- 1. Upstream APIs --------------------------------------------------------
CREATE TABLE "upstream_apis" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "slug" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "base_url" VARCHAR(500) NOT NULL,
    "timeout_ms" INTEGER NOT NULL DEFAULT 5000,
    "cache_ttl_seconds" INTEGER NOT NULL DEFAULT 0,
    "rate_limit_per_minute" INTEGER NOT NULL DEFAULT 600,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "upstream_apis_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "uq_upstream_api_org_slug" ON "upstream_apis"("organization_id", "slug");
ALTER TABLE "upstream_apis" ADD CONSTRAINT "upstream_apis_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 2. Every user owns a personal organization -------------------------------
INSERT INTO "organizations" ("id", "name", "slug", "owner_id", "created_at", "updated_at", "created_by")
SELECT gen_random_uuid(),
       split_part(u."email", '@', 1) || '''s workspace',
       'org-' || left(replace(u."id"::text, '-', ''), 12),
       u."id", now(), now(), 'MIGRATION'
FROM "users" u
WHERE NOT EXISTS (SELECT 1 FROM "organizations" o WHERE o."owner_id" = u."id" AND o."is_deleted" = false);

INSERT INTO "team_members" ("id", "organization_id", "user_id", "invited_email", "role", "status", "created_at", "updated_at")
SELECT gen_random_uuid(), o."id", o."owner_id", u."email", 'OWNER', 'ACTIVE', now(), now()
FROM "organizations" o
JOIN "users" u ON u."id" = o."owner_id"
WHERE NOT EXISTS (
  SELECT 1 FROM "team_members" m WHERE m."organization_id" = o."id" AND m."user_id" = o."owner_id"
);

-- 3. API keys: attach to the creator's organization, store only a hash -----
ALTER TABLE "api_keys"
  ADD COLUMN "organization_id" UUID,
  ADD COLUMN "key_prefix" VARCHAR(16),
  ADD COLUMN "key_hash" CHAR(64),
  ADD COLUMN "allowed_apis" TEXT[] DEFAULT ARRAY[]::TEXT[];

UPDATE "api_keys" k
SET "organization_id" = (
      SELECT o."id" FROM "organizations" o
      WHERE o."owner_id" = k."user_id" AND o."is_deleted" = false
      ORDER BY o."created_at" LIMIT 1),
    "key_prefix" = left(k."api_key", 12),
    -- Same digest the application computes: hex(SHA-256(utf8 key)).
    "key_hash" = encode(sha256(convert_to(k."api_key", 'UTF8')), 'hex');

ALTER TABLE "api_keys"
  ALTER COLUMN "organization_id" SET NOT NULL,
  ALTER COLUMN "key_prefix" SET NOT NULL,
  ALTER COLUMN "key_hash" SET NOT NULL;

DROP INDEX "api_keys_api_key_key";
DROP INDEX "idx_api_keys_user";
ALTER TABLE "api_keys" DROP COLUMN "api_key", DROP COLUMN "scopes";
CREATE UNIQUE INDEX "api_keys_key_hash_key" ON "api_keys"("key_hash");
CREATE INDEX "idx_api_keys_org" ON "api_keys"("organization_id", "is_deleted");
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Plaintext copies of keys on the user row and in the rotation history go away.
DROP INDEX "users_api_key_key";
DROP INDEX "idx_users_api_key";
ALTER TABLE "users" DROP COLUMN "api_key";
DROP TABLE "api_key_rotations";

-- 4. Firewall rules: per organization, NULL = platform-wide -----------------
ALTER TABLE "ip_firewall_rules" ADD COLUMN "organization_id" UUID;
CREATE INDEX "idx_firewall_org" ON "ip_firewall_rules"("organization_id", "is_active");
ALTER TABLE "ip_firewall_rules" ADD CONSTRAINT "ip_firewall_rules_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5. Endpoint policies now belong to an upstream API. The old rows pointed at
--    paths of the removed simulated catalogue and cannot be mapped; drop them.
DELETE FROM "endpoint_policies";
DROP INDEX "idx_endpoint_policies_path_method";
ALTER TABLE "endpoint_policies"
  DROP COLUMN "burst_capacity",
  DROP COLUMN "json_schema_validation",
  DROP COLUMN "rate_limit_per_min",
  ADD COLUMN "organization_id" UUID NOT NULL,
  ADD COLUMN "upstream_api_id" UUID NOT NULL,
  ALTER COLUMN "http_method" SET DEFAULT '*';
CREATE INDEX "idx_endpoint_policies_api" ON "endpoint_policies"("upstream_api_id", "is_active");
ALTER TABLE "endpoint_policies" ADD CONSTRAINT "endpoint_policies_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "endpoint_policies" ADD CONSTRAINT "endpoint_policies_upstream_api_id_fkey"
  FOREIGN KEY ("upstream_api_id") REFERENCES "upstream_apis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 6. Traces and audit logs are scoped to an organization -------------------
ALTER TABLE "request_traces"
  ADD COLUMN "organization_id" UUID,
  ADD COLUMN "upstream_api_id" UUID,
  ADD COLUMN "api_key_id" UUID,
  ADD COLUMN "client_ip" VARCHAR(45);
CREATE INDEX "idx_request_traces_org_time" ON "request_traces"("organization_id", "timestamp" DESC);

ALTER TABLE "audit_logs" ADD COLUMN "organization_id" UUID;
CREATE INDEX "idx_audit_org" ON "audit_logs"("organization_id", "created_at" DESC);
