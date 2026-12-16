-- Convert free-text status/role columns into PostgreSQL enums.
--
-- `prisma migrate diff` proposes DROP COLUMN + ADD COLUMN for these type
-- changes, which would silently wipe every user's role and every ticket's
-- status. This migration converts the columns in place instead, mapping the
-- legacy string values onto the new enum values.

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'USER');
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'LOCKED');
CREATE TYPE "MemberRole" AS ENUM ('OWNER', 'ADMIN', 'DEVELOPER', 'SUPPORT', 'VIEWER');
CREATE TYPE "MemberStatus" AS ENUM ('PENDING', 'ACTIVE', 'REVOKED');
CREATE TYPE "FirewallRuleType" AS ENUM ('ALLOW', 'DENY');
CREATE TYPE "TicketPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');
CREATE TYPE "TicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED');

-- users.role: ROLE_ADMIN -> ADMIN, anything else -> USER
ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "users" ALTER COLUMN "role" TYPE "UserRole"
  USING (CASE WHEN "role" = 'ROLE_ADMIN' THEN 'ADMIN' ELSE 'USER' END)::"UserRole";
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'USER';

-- users.status: anything that is not ACTIVE is treated as locked
ALTER TABLE "users" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "users" ALTER COLUMN "status" TYPE "UserStatus"
  USING (CASE WHEN "status" = 'ACTIVE' THEN 'ACTIVE' ELSE 'LOCKED' END)::"UserStatus";
ALTER TABLE "users" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

-- team_members.role / status
ALTER TABLE "team_members" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "team_members" ALTER COLUMN "role" TYPE "MemberRole"
  USING (CASE WHEN "role" IN ('OWNER', 'ADMIN', 'DEVELOPER', 'SUPPORT', 'VIEWER')
              THEN "role" ELSE 'DEVELOPER' END)::"MemberRole";
ALTER TABLE "team_members" ALTER COLUMN "role" SET DEFAULT 'DEVELOPER';

ALTER TABLE "team_members" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "team_members" ALTER COLUMN "status" TYPE "MemberStatus"
  USING (CASE WHEN "status" IN ('PENDING', 'ACTIVE', 'REVOKED')
              THEN "status" ELSE 'PENDING' END)::"MemberStatus";
ALTER TABLE "team_members" ALTER COLUMN "status" SET DEFAULT 'PENDING';

-- ip_firewall_rules.rule_type
ALTER TABLE "ip_firewall_rules" ALTER COLUMN "rule_type" DROP DEFAULT;
ALTER TABLE "ip_firewall_rules" ALTER COLUMN "rule_type" TYPE "FirewallRuleType"
  USING (CASE WHEN upper("rule_type") = 'ALLOW' THEN 'ALLOW' ELSE 'DENY' END)::"FirewallRuleType";
ALTER TABLE "ip_firewall_rules" ALTER COLUMN "rule_type" SET DEFAULT 'DENY';

-- support_tickets.priority / status
ALTER TABLE "support_tickets" ALTER COLUMN "priority" DROP DEFAULT;
ALTER TABLE "support_tickets" ALTER COLUMN "priority" TYPE "TicketPriority"
  USING (CASE WHEN "priority" IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')
              THEN "priority" ELSE 'MEDIUM' END)::"TicketPriority";
ALTER TABLE "support_tickets" ALTER COLUMN "priority" SET DEFAULT 'MEDIUM';

ALTER TABLE "support_tickets" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "support_tickets" ALTER COLUMN "status" TYPE "TicketStatus"
  USING (CASE WHEN "status" IN ('OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED')
              THEN "status" ELSE 'OPEN' END)::"TicketStatus";
ALTER TABLE "support_tickets" ALTER COLUMN "status" SET DEFAULT 'OPEN';

-- Drop tables that only backed simulated features (mock APIs, AI copilot,
-- traffic replay, SLA probes). Their history remains in Git.
DROP TABLE "mock_endpoints";
DROP TABLE "ai_chat_logs";
DROP TABLE "traffic_replay_jobs";
DROP TABLE "sla_probes";
