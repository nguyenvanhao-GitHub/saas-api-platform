-- A ticket belongs to the organization it is about, like all other customer data.
ALTER TABLE "support_tickets"
  ADD COLUMN "organization_id" UUID,
  -- Time spent waiting for the customer does not count towards the deadline.
  ADD COLUMN "waiting_since" TIMESTAMPTZ(6);

-- Older tickets: the requester's own organization, else the one they joined first.
UPDATE "support_tickets" t SET "organization_id" = home."organization_id"
FROM (
  SELECT DISTINCT ON (m."user_id") m."user_id", m."organization_id"
  FROM "team_members" m
  JOIN "organizations" o ON o."id" = m."organization_id"
  WHERE m."status" = 'ACTIVE' AND NOT m."is_deleted" AND NOT o."is_deleted"
  ORDER BY m."user_id", (o."owner_id" = m."user_id") DESC, m."created_at"
) home
WHERE home."user_id" = t."user_id";

UPDATE "support_tickets" SET "waiting_since" = "updated_at" WHERE "status" = 'WAITING_CUSTOMER';
-- A resolution time on a ticket that was taken up again was never cleared.
UPDATE "support_tickets" SET "resolved_at" = NULL WHERE "status" NOT IN ('RESOLVED', 'CLOSED');

ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "idx_support_tickets_org" ON "support_tickets" ("organization_id", "created_at" DESC);
