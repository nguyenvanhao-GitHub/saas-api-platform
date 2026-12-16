-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(64) NOT NULL,
    "password_hash" VARCHAR(128) NOT NULL,
    "full_name" VARCHAR(100) NOT NULL,
    "role" VARCHAR(32) NOT NULL DEFAULT 'ROLE_DEVELOPER',
    "api_key" VARCHAR(64),
    "status" VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_products" (
    "id" UUID NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" TEXT,
    "base_price" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "plan_type" VARCHAR(32) NOT NULL DEFAULT 'METERED',
    "rate_limit_per_minute" INTEGER NOT NULL DEFAULT 60,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "api_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscriptions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    "total_requests_used" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "invoice_number" VARCHAR(64) NOT NULL,
    "user_id" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "s3_pdf_url" VARCHAR(255),
    "status" VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_endpoints" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "target_url" VARCHAR(255) NOT NULL,
    "secret_key" VARCHAR(64) NOT NULL,
    "events" VARCHAR(255) NOT NULL DEFAULT 'invoice.paid,subscription.created',
    "status" VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "webhook_endpoints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_delivery_logs" (
    "id" UUID NOT NULL,
    "endpoint_id" UUID NOT NULL,
    "event_type" VARCHAR(64) NOT NULL,
    "payload" TEXT NOT NULL,
    "response_status" INTEGER,
    "response_body" TEXT,
    "latency_ms" BIGINT NOT NULL DEFAULT 0,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(32) NOT NULL DEFAULT 'DELIVERED',
    "next_retry_at" TIMESTAMPTZ(6),
    "success" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "webhook_delivery_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "invoice_id" UUID,
    "payment_method" VARCHAR(32) NOT NULL DEFAULT 'CREDIT_CARD',
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(8) NOT NULL DEFAULT 'USD',
    "transaction_reference" VARCHAR(100) NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    "payment_gateway_response" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coupons" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "discount_type" VARCHAR(16) NOT NULL DEFAULT 'PERCENTAGE',
    "discount_value" DECIMAL(12,2) NOT NULL,
    "max_uses" INTEGER NOT NULL DEFAULT 100,
    "times_used" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(6),
    "status" VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "user_email" VARCHAR(64),
    "action" VARCHAR(64) NOT NULL,
    "resource_type" VARCHAR(64) NOT NULL,
    "resource_id" VARCHAR(64),
    "client_ip" VARCHAR(45),
    "user_agent" VARCHAR(255),
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "content" TEXT NOT NULL,
    "type" VARCHAR(32) NOT NULL DEFAULT 'INFO',
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_key_rotations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "old_api_key_masked" VARCHAR(64) NOT NULL,
    "reason" VARCHAR(255) DEFAULT 'User requested key rotation',
    "ip_address" VARCHAR(45),
    "rotated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "api_key_rotations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_keys" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "key_name" VARCHAR(100) NOT NULL,
    "api_key" VARCHAR(64) NOT NULL,
    "scopes" VARCHAR(255) DEFAULT 'read:all,write:all',
    "ip_whitelist" TEXT,
    "rate_limit_per_minute" INTEGER NOT NULL DEFAULT 60,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "expires_at" TIMESTAMPTZ(6),
    "last_used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usage_alerts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "threshold_percentage" INTEGER NOT NULL DEFAULT 80,
    "channel" VARCHAR(30) NOT NULL DEFAULT 'IN_APP',
    "destination" VARCHAR(500),
    "is_triggered" BOOLEAN NOT NULL DEFAULT false,
    "last_triggered_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "usage_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "owner_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_members" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID,
    "invited_email" VARCHAR(255) NOT NULL,
    "role" VARCHAR(30) NOT NULL DEFAULT 'DEVELOPER',
    "status" VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "team_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mock_endpoints" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "path" VARCHAR(255) NOT NULL,
    "http_method" VARCHAR(10) NOT NULL DEFAULT 'GET',
    "response_status" INTEGER NOT NULL DEFAULT 200,
    "response_body" TEXT NOT NULL DEFAULT '{}',
    "response_headers" TEXT DEFAULT '{"Content-Type": "application/json"}',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "call_count" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "mock_endpoints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ip_firewall_rules" (
    "id" UUID NOT NULL,
    "rule_type" VARCHAR(20) NOT NULL DEFAULT 'DENY',
    "cidr_ip" VARCHAR(50) NOT NULL,
    "description" VARCHAR(255),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "blocked_hits" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ip_firewall_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_chat_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "prompt" TEXT NOT NULL,
    "response_text" TEXT NOT NULL,
    "language_used" VARCHAR(30) DEFAULT 'JAVASCRIPT',
    "tokens_used" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_by" VARCHAR(64),
    "updated_by" VARCHAR(64),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "ai_chat_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "endpoint_policies" (
    "id" UUID NOT NULL,
    "endpoint_path" VARCHAR(255) NOT NULL,
    "http_method" VARCHAR(10) NOT NULL,
    "rate_limit_per_min" INTEGER NOT NULL DEFAULT 60,
    "burst_capacity" INTEGER NOT NULL DEFAULT 10,
    "json_schema_validation" TEXT,
    "is_pii_masking_enabled" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "endpoint_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "request_traces" (
    "id" UUID NOT NULL,
    "trace_id" VARCHAR(64) NOT NULL,
    "span_id" VARCHAR(64) NOT NULL,
    "parent_span_id" VARCHAR(64),
    "service_name" VARCHAR(100) NOT NULL,
    "endpoint" VARCHAR(255) NOT NULL,
    "http_method" VARCHAR(10) NOT NULL,
    "http_status" INTEGER NOT NULL,
    "duration_ms" BIGINT NOT NULL,
    "gateway_latency_ms" BIGINT NOT NULL DEFAULT 0,
    "auth_latency_ms" BIGINT NOT NULL DEFAULT 0,
    "upstream_latency_ms" BIGINT NOT NULL DEFAULT 0,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "request_traces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "traffic_replay_jobs" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "target_env_url" VARCHAR(500) NOT NULL,
    "recorded_requests_count" INTEGER NOT NULL DEFAULT 0,
    "success_count" INTEGER NOT NULL DEFAULT 0,
    "failed_count" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "traffic_replay_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_probes" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "target_url" VARCHAR(500) NOT NULL,
    "http_method" VARCHAR(10) NOT NULL DEFAULT 'GET',
    "expected_status" INTEGER NOT NULL DEFAULT 200,
    "check_interval_seconds" INTEGER NOT NULL DEFAULT 60,
    "last_latency_ms" BIGINT NOT NULL DEFAULT 0,
    "uptime_percentage" DECIMAL(5,2) NOT NULL DEFAULT 99.99,
    "status" VARCHAR(50) NOT NULL DEFAULT 'HEALTHY',
    "last_checked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sla_probes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "category" VARCHAR(64) NOT NULL DEFAULT 'API_GATEWAY',
    "priority" VARCHAR(16) NOT NULL DEFAULT 'MEDIUM',
    "status" VARCHAR(32) NOT NULL DEFAULT 'OPEN',
    "assignee_email" VARCHAR(64),
    "sla_response_due_at" TIMESTAMPTZ(6) NOT NULL,
    "sla_resolution_due_at" TIMESTAMPTZ(6) NOT NULL,
    "first_responded_at" TIMESTAMPTZ(6),
    "resolved_at" TIMESTAMPTZ(6),
    "sla_breached" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_ticket_comments" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "author_email" VARCHAR(64) NOT NULL,
    "author_role" VARCHAR(32) NOT NULL,
    "body" TEXT NOT NULL,
    "is_internal" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_ticket_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_api_key_key" ON "users"("api_key");

-- CreateIndex
CREATE INDEX "idx_users_email" ON "users"("email");

-- CreateIndex
CREATE INDEX "idx_users_api_key" ON "users"("api_key");

-- CreateIndex
CREATE UNIQUE INDEX "api_products_code_key" ON "api_products"("code");

-- CreateIndex
CREATE INDEX "idx_subscriptions_user_status" ON "subscriptions"("user_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_user_product" ON "subscriptions"("user_id", "product_id");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_invoice_number_key" ON "invoices"("invoice_number");

-- CreateIndex
CREATE INDEX "idx_invoices_user_created" ON "invoices"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_webhooks_user" ON "webhook_endpoints"("user_id", "status");

-- CreateIndex
CREATE INDEX "idx_webhook_delivery_logs_wh" ON "webhook_delivery_logs"("endpoint_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_transaction_reference_key" ON "payment_transactions"("transaction_reference");

-- CreateIndex
CREATE INDEX "idx_payments_user_inv" ON "payment_transactions"("user_id", "invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");

-- CreateIndex
CREATE INDEX "idx_coupons_code" ON "coupons"("code", "status");

-- CreateIndex
CREATE INDEX "idx_audit_user_action" ON "audit_logs"("user_id", "action", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_notifications_user_read" ON "notifications"("user_id", "is_read", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "api_keys_api_key_key" ON "api_keys"("api_key");

-- CreateIndex
CREATE INDEX "idx_api_keys_user" ON "api_keys"("user_id", "is_active", "is_deleted");

-- CreateIndex
CREATE INDEX "idx_usage_alerts_user_id" ON "usage_alerts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "uq_org_invited_email" ON "team_members"("organization_id", "invited_email");

-- CreateIndex
CREATE UNIQUE INDEX "uq_user_path_method" ON "mock_endpoints"("user_id", "path", "http_method");

-- CreateIndex
CREATE INDEX "idx_endpoint_policies_path_method" ON "endpoint_policies"("endpoint_path", "http_method");

-- CreateIndex
CREATE INDEX "idx_request_traces_trace_id" ON "request_traces"("trace_id");

-- CreateIndex
CREATE INDEX "idx_request_traces_timestamp" ON "request_traces"("timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_code_key" ON "support_tickets"("code");

-- CreateIndex
CREATE INDEX "idx_support_tickets_status_prio" ON "support_tickets"("status", "priority", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_support_tickets_user" ON "support_tickets"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_ticket_comments_ticket" ON "support_ticket_comments"("ticket_id", "created_at" ASC);

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "api_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_endpoints" ADD CONSTRAINT "webhook_endpoints_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_delivery_logs" ADD CONSTRAINT "webhook_delivery_logs_endpoint_id_fkey" FOREIGN KEY ("endpoint_id") REFERENCES "webhook_endpoints"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_key_rotations" ADD CONSTRAINT "api_key_rotations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_keys" ADD CONSTRAINT "api_keys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usage_alerts" ADD CONSTRAINT "usage_alerts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mock_endpoints" ADD CONSTRAINT "mock_endpoints_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_chat_logs" ADD CONSTRAINT "ai_chat_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket_comments" ADD CONSTRAINT "support_ticket_comments_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

