# Bản đồ mã nguồn

Phụ lục của [prompt phát triển](AI_PROJECT_PROMPT.md). Phần đầu do người viết. Bảng API và chỉ mục tệp ở dưới do `node docs/source-map.mjs` tạo từ Git và OpenAPI. Chạy lại lệnh đó sau khi thêm route hoặc tệp.

## Nên đọc trước

Đọc [tiến độ](PRODUCTION_READINESS.md) và [cách chạy thử](PILOT_RUNBOOK.md) trước.

- [Khởi tạo quản trị](../saas-api-platform-backend/src/operations/admin-access.ts), [quyền runtime](../deploy/runtime-grants.sql), [kiểm thử phân quyền giữa tổ chức](../saas-api-platform-backend/test/isolation.e2e-spec.ts) và [che dữ liệu](../saas-api-platform-backend/src/modules/gateway/domain/mask-response.ts).
- [Thử lỗi Redis và PostgreSQL](../deploy/fault-drill.cjs), [kiểm tra cấu hình Compose và quyền tài khoản](../deploy/check-production.mjs), [kiểm tra bản phát hành](../deploy/release.mjs) và [đối soát kỳ chỉ đọc](../saas-api-platform-backend/src/operations/review-period.ts).
- [Migration pilot](../saas-api-platform-backend/prisma/migrations/20261220000000_pilot/migration.sql) thêm EmailAction, UsageEvent, WebhookOutbox cùng trường phiên, xác minh, kỳ và chi tiết hóa đơn.
- [Migration email](../saas-api-platform-backend/prisma/migrations/20261221000000_mail_delivery/migration.sql) thêm trạng thái gửi và thử lại cho [worker gửi thư qua Gmail hoặc SMTP](../saas-api-platform-backend/src/modules/identity/infrastructure/gmail-delivery.ts). Xem [xác thực TOTP](../saas-api-platform-backend/src/shared/auth/admin-mfa.ts), [khôi phục mật khẩu](../saas-api-platform-frontend/src/app/features/auth/recovery.component.ts), [kiểm thử trình duyệt](../e2e/tests/recovery.spec.ts) và [cấu hình, vận hành](EMAIL_AND_ACCESS.md).
- [Migration hủy gói và mã giảm giá](../saas-api-platform-backend/prisma/migrations/20261222000000_subscription_cancellation_and_coupon/migration.sql) thêm `cancelledAt` và điều khoản coupon vào Subscription. Xem [mua và hủy gói](../saas-api-platform-backend/src/modules/billing/application/catalog.service.ts) và [kiểm thử trình duyệt](../e2e/tests/plans-and-organizations.spec.ts).
- [Kết nối PostgreSQL bằng UTC](../saas-api-platform-backend/src/shared/prisma/pg-adapter.ts), [việc nền phải xong trước khi tắt](../saas-api-platform-backend/src/shared/background/background-tasks.service.ts) và [thứ tự tắt](../saas-api-platform-backend/src/shared/shared.module.ts).
- [Dọn nhật ký cũ](../saas-api-platform-backend/src/modules/observability/application/log-retention.service.ts), [kiểm tra lỗ hổng thư viện](../deploy/check-dependencies.mjs) và [cập nhật thư viện định kỳ](../.github/dependabot.yml).
- [Migration ngôn ngữ và email thông báo](../saas-api-platform-backend/prisma/migrations/20261222100000_account_language_and_notification_email/migration.sql) thêm `users.locale` và trạng thái gửi thư của thông báo. Xem [worker gửi thông báo](../saas-api-platform-backend/src/modules/identity/infrastructure/notification-mailer.ts) và [loại thông báo được gửi thư](../saas-api-platform-backend/src/shared/i18n/notifications.ts).
- Quản trị: [khóa tài khoản và tìm kiếm](../saas-api-platform-frontend/src/app/features/admin/users/users.component.ts), [gói và hóa đơn của khách hàng](../saas-api-platform-frontend/src/app/features/admin/customer-billing/customer-billing.component.ts), [kiểm thử trình duyệt](../e2e/tests/administration.spec.ts). Route mới: PATCH `users/{id}/status`.
- Giao diện dùng chung của console: [trạng thái tải](../saas-api-platform-frontend/src/app/core/utils/loader.ts) với [khung hiển thị](../saas-api-platform-frontend/src/app/core/components/load-state.component.ts), [chống gửi hai lần](../saas-api-platform-frontend/src/app/core/utils/action.ts), [hộp thoại](../saas-api-platform-frontend/src/app/core/components/dialog.component.ts), [câu hỏi xác nhận](../saas-api-platform-frontend/src/app/core/services/confirm.service.ts), [bảng thành thẻ trên điện thoại](../saas-api-platform-frontend/src/app/core/directives/card-table.directive.ts) và [kết nối trực tiếp](../saas-api-platform-frontend/src/app/core/services/realtime-socket.service.ts). Trang mới có dữ liệu phải thêm vào [bài kiểm thử chung](../saas-api-platform-frontend/src/app/features/page-states.spec.ts). Xem [kiểm thử trình duyệt](../e2e/tests/reliability.spec.ts).
- [Mã hành động của audit](../saas-api-platform-backend/src/shared/audit/audit-actions.ts): thêm mã mới thì thêm vào [bộ lọc](../saas-api-platform-frontend/src/app/core/models/audit-actions.ts) và năm từ điển, thiếu thì build hoặc test sẽ báo.
- Xem [xác minh và lời mời](../saas-api-platform-backend/src/modules/identity/application/email-actions.service.ts), [ghi nhận sử dụng](../saas-api-platform-backend/src/modules/gateway/application/usage-recorder.service.ts), [outbox](../saas-api-platform-backend/src/modules/webhooks/application/webhooks.service.ts) và [giao diện email](../saas-api-platform-frontend/src/app/features/auth/email-actions.component.ts).
- Tính tiền: [phép tính theo tháng dùng chung](../saas-api-platform-backend/src/modules/billing/domain/period-billing.ts), [tự lập hóa đơn](../saas-api-platform-backend/src/modules/billing/application/monthly-invoicer.ts), [giao diện gói](../saas-api-platform-frontend/src/app/features/billing/marketplace/marketplace.component.ts). [Migration](../saas-api-platform-backend/prisma/migrations/20261223000000_billing_terms_and_history/migration.sql) lưu giá và điều khoản vào Subscription.
- Webhook: [hàng đợi, thử lại, gửi lại](../saas-api-platform-backend/src/modules/webhooks/application/webhooks.service.ts), [gửi và ký](../saas-api-platform-backend/src/modules/webhooks/infrastructure/webhook-dispatcher.ts), [migration](../saas-api-platform-backend/prisma/migrations/20261223010000_webhook_delivery/migration.sql).
- Ticket thuộc tổ chức: [migration](../saas-api-platform-backend/prisma/migrations/20261223020000_support_ticket_organization/migration.sql), [quy tắc SLA](../saas-api-platform-backend/src/modules/support/domain/ticket-sla.rules.ts).
- Tạm ngưng tổ chức: [migration](../saas-api-platform-backend/prisma/migrations/20261223030000_organization_status/migration.sql), [dịch vụ tổ chức](../saas-api-platform-backend/src/modules/identity/application/organizations.service.ts), [giới hạn đăng nhập sai](../saas-api-platform-backend/src/modules/identity/application/login-attempts.service.ts).
- Vận hành: [Caddy](../deploy/caddy/Caddyfile), [đóng gói và đẩy image](../deploy/publish.mjs), [sao lưu](../deploy/backup.mjs), [kiểm tra khôi phục](../deploy/restore-check.mjs), [theo dõi máy chủ](../deploy/watch.mjs), [hướng dẫn](deploy-vps.md).
- Portal: [chọn ngôn ngữ](../saas-api-platform-portal/src/proxy.ts), [bản nháp điều khoản và quyền riêng tư](../saas-api-platform-portal/src/content/legal), [mã mẫu trong tài liệu](../saas-api-platform-portal/src/content/docs/samples), [kiểm thử trình duyệt](../e2e/tests/portal.spec.ts).

<!-- source-map.mjs writes everything below this line -->

## API quản trị và API công khai

97 đường dẫn, 114 thao tác. Gateway `/gw` nằm ngoài danh sách này. Dấu — là phản hồi không có nội dung.

| HTTP | Đường dẫn | operationId | 2xx | Kiểu nội dung |
|---|---|---|---|---|
| POST | `/api/v1/auth/forgot-password` | AuthController_forgot | 204 | — |
| POST | `/api/v1/auth/reset-password` | AuthController_reset | 204 | — |
| POST | `/api/v1/auth/request-verification` | AuthController_requestVerification | 204 | — |
| POST | `/api/v1/auth/verify-email` | AuthController_verify | 204 | — |
| POST | `/api/v1/auth/accept-invitation` | AuthController_accept | 200 | application/json |
| POST | `/api/v1/auth/change-password` | AuthController_changePassword | 200 | application/json |
| POST | `/api/v1/auth/register` | AuthController_register | 201 | application/json |
| POST | `/api/v1/auth/login` | AuthController_login | 200 | application/json |
| POST | `/api/v1/auth/refresh-token` | AuthController_refresh | 200 | application/json |
| POST | `/api/v1/auth/switch-organization` | AuthController_switchOrganization | 200 | application/json |
| GET | `/api/v1/auth/me` | AuthController_me | 200 | application/json |
| POST | `/api/v1/auth/logout` | AuthController_logout | 200 | application/json |
| GET | `/api/v1/auth/oauth` | OAuthController_providers | 200 | application/json |
| GET | `/api/v1/users/me` | UsersController_me | 200 | application/json |
| PUT | `/api/v1/users/me` | UsersController_updateMe | 200 | application/json |
| GET | `/api/v1/users` | UsersController_list | 200 | application/json |
| PATCH | `/api/v1/users/{id}/status` | UsersController_setStatus | 200 | application/json |
| GET | `/api/v1/organizations` | OrganizationsController_mine | 200 | application/json |
| POST | `/api/v1/organizations` | OrganizationsController_create | 201 | application/json |
| PATCH | `/api/v1/organizations/current` | OrganizationsController_rename | 200 | application/json |
| GET | `/api/v1/teams` | TeamsController_current | 200 | application/json |
| POST | `/api/v1/teams/leave` | TeamsController_leave | 200 | application/json |
| POST | `/api/v1/teams/transfer-ownership` | TeamsController_transfer | 200 | application/json |
| POST | `/api/v1/teams/invite` | TeamsController_invite | 201 | application/json |
| PATCH | `/api/v1/teams/members/{memberId}/role` | TeamsController_updateRole | 200 | application/json |
| DELETE | `/api/v1/teams/members/{memberId}` | TeamsController_remove | 200 | application/json |
| GET | `/api/v1/admin/organizations` | AdminOrganizationsController_list | 200 | application/json |
| PATCH | `/api/v1/admin/organizations/{id}/status` | AdminOrganizationsController_setStatus | 200 | application/json |
| GET | `/api/v1/upstream-apis` | UpstreamApisController_list | 200 | application/json |
| POST | `/api/v1/upstream-apis` | UpstreamApisController_create | 201 | application/json |
| GET | `/api/v1/upstream-apis/{id}` | UpstreamApisController_get | 200 | application/json |
| PATCH | `/api/v1/upstream-apis/{id}` | UpstreamApisController_update | 200 | application/json |
| DELETE | `/api/v1/upstream-apis/{id}` | UpstreamApisController_remove | 200 | application/json |
| GET | `/api/v1/api-keys` | ApiKeysController_list | 200 | application/json |
| POST | `/api/v1/api-keys` | ApiKeysController_create | 201 | application/json |
| PATCH | `/api/v1/api-keys/{id}` | ApiKeysController_update | 200 | application/json |
| DELETE | `/api/v1/api-keys/{id}` | ApiKeysController_revoke | 200 | application/json |
| PATCH | `/api/v1/api-keys/{id}/toggle` | ApiKeysController_toggle | 200 | application/json |
| GET | `/api/v1/firewall` | FirewallController_list | 200 | application/json |
| POST | `/api/v1/firewall` | FirewallController_create | 201 | application/json |
| PATCH | `/api/v1/firewall/{id}/toggle` | FirewallController_toggle | 200 | application/json |
| DELETE | `/api/v1/firewall/{id}` | FirewallController_remove | 200 | application/json |
| GET | `/api/v1/platform/firewall` | PlatformFirewallController_list | 200 | application/json |
| POST | `/api/v1/platform/firewall` | PlatformFirewallController_create | 201 | application/json |
| PATCH | `/api/v1/platform/firewall/{id}/toggle` | PlatformFirewallController_toggle | 200 | application/json |
| DELETE | `/api/v1/platform/firewall/{id}` | PlatformFirewallController_remove | 200 | application/json |
| GET | `/api/v1/endpoint-policies` | EndpointPoliciesController_list | 200 | application/json |
| POST | `/api/v1/endpoint-policies` | EndpointPoliciesController_create | 201 | application/json |
| PATCH | `/api/v1/endpoint-policies/{id}/toggle` | EndpointPoliciesController_toggle | 200 | application/json |
| DELETE | `/api/v1/endpoint-policies/{id}` | EndpointPoliciesController_remove | 204 | — |
| POST | `/api/v1/endpoint-policies/mask-preview` | EndpointPoliciesController_maskPreview | 200 | application/json |
| GET | `/api/v1/usage/summary` | UsageController_summary | 200 | application/json |
| GET | `/api/v1/analytics/overview` | AnalyticsController_overview | 200 | application/json |
| GET | `/api/v1/analytics/mongo-summary` | AnalyticsController_mongoSummary | 200 | application/json |
| POST | `/api/v1/analytics/anomalies/detect` | AnalyticsController_detectAnomalies | 200 | application/json |
| GET | `/api/v1/traces` | TracesController_recent | 200 | application/json |
| GET | `/api/v1/traces/{traceId}/waterfall` | TracesController_waterfall | 200 | application/json |
| GET | `/api/v1/reports/admin/dashboard` | DashboardsController_admin | 200 | application/json |
| GET | `/api/v1/reports/developer/dashboard` | DashboardsController_developer | 200 | application/json |
| GET | `/api/v1/alerts` | AlertsController_list | 200 | application/json |
| POST | `/api/v1/alerts` | AlertsController_create | 201 | application/json |
| DELETE | `/api/v1/alerts/{id}` | AlertsController_remove | 200 | application/json |
| POST | `/api/v1/alerts/{id}/test` | AlertsController_test | 200 | application/json |
| GET | `/api/v1/notifications/me` | NotificationsController_mine | 200 | application/json |
| GET | `/api/v1/notifications/unread-count` | NotificationsController_unreadCount | 200 | application/json |
| PATCH | `/api/v1/notifications/{id}/read` | NotificationsController_markRead | 200 | application/json |
| POST | `/api/v1/notifications/read-all` | NotificationsController_markAllRead | 200 | application/json |
| GET | `/api/v1/audit-logs` | AuditLogsController_list | 200 | application/json |
| GET | `/api/v1/audit-logs/organization` | AuditLogsController_organization | 200 | application/json |
| GET | `/api/v1/webhooks/me` | WebhooksController_list | 200 | application/json |
| POST | `/api/v1/webhooks` | WebhooksController_create | 201 | application/json |
| PATCH | `/api/v1/webhooks/{id}` | WebhooksController_update | 200 | application/json |
| DELETE | `/api/v1/webhooks/{id}` | WebhooksController_remove | 204 | — |
| POST | `/api/v1/webhooks/{id}/rotate-secret` | WebhooksController_rotateSecret | 200 | application/json |
| POST | `/api/v1/webhooks/{id}/test` | WebhooksController_test | 200 | application/json |
| GET | `/api/v1/webhooks/{id}/failed` | WebhooksController_failed | 200 | application/json |
| POST | `/api/v1/webhooks/{id}/replay` | WebhooksController_replayAll | 200 | application/json |
| POST | `/api/v1/webhooks/{id}/replay/{eventId}` | WebhooksController_replay | 204 | — |
| GET | `/api/v1/webhooks/{id}/logs` | WebhooksController_logs | 200 | application/json |
| POST | `/api/v1/billing/quote` | BillingEngineController_quote | 200 | application/json |
| GET | `/api/v1/products` | ProductsController_list | 200 | application/json |
| POST | `/api/v1/products` | ProductsController_create | 201 | application/json |
| GET | `/api/v1/products/{id}` | ProductsController_get | 200 | application/json |
| PUT | `/api/v1/products/{id}` | ProductsController_update | 200 | application/json |
| DELETE | `/api/v1/products/{id}` | ProductsController_remove | 204 | — |
| GET | `/api/v1/subscriptions/me` | SubscriptionsController_mine | 200 | application/json |
| GET | `/api/v1/subscriptions/admin` | SubscriptionsController_all | 200 | application/json |
| POST | `/api/v1/subscriptions/{productId}` | SubscriptionsController_subscribe | 201 | application/json |
| POST | `/api/v1/subscriptions/{id}/cancel` | SubscriptionsController_cancel | 200 | application/json |
| GET | `/api/v1/coupons` | CouponsController_list | 200 | application/json |
| POST | `/api/v1/coupons` | CouponsController_create | 201 | application/json |
| POST | `/api/v1/coupons/validate` | CouponsController_validate | 200 | application/json |
| DELETE | `/api/v1/coupons/{id}` | CouponsController_remove | 204 | — |
| GET | `/api/v1/invoices/usage/daily` | InvoicesController_daily | 200 | application/json |
| GET | `/api/v1/invoices/estimate` | InvoicesController_estimate | 200 | application/json |
| POST | `/api/v1/invoices/generate` | InvoicesController_generate | 201 | application/json |
| GET | `/api/v1/invoices/me` | InvoicesController_mine | 200 | application/json |
| GET | `/api/v1/invoices/admin` | InvoicesController_all | 200 | application/json |
| POST | `/api/v1/invoices/{id}/cancel` | InvoicesController_cancel | 200 | application/json |
| GET | `/api/v1/invoices/export/csv` | InvoicesController_exportCsv | 200 | text/csv |
| GET | `/api/v1/invoices/{id}/pdf` | InvoicesController_pdf | 200 | application/pdf |
| GET | `/api/v1/payments/options` | PaymentsController_options | 200 | application/json |
| GET | `/api/v1/payments/admin` | PaymentsController_review | 200 | application/json |
| POST | `/api/v1/payments/admin/{id}/resolve` | PaymentsController_resolve | 200 | application/json |
| GET | `/api/v1/payments/vietqr/{invoiceId}` | PaymentsController_vietQr | 200 | application/json |
| POST | `/api/v1/payments/vietqr/callback` | PaymentsController_callback | 200 | application/json |
| POST | `/api/v1/payments/sandbox/vietqr/{invoiceId}/simulate` | PaymentsController_simulate | 200 | application/json |
| POST | `/api/v1/support-tickets` | SupportTicketsController_create | 201 | application/json |
| GET | `/api/v1/support-tickets` | SupportTicketsController_list | 200 | application/json |
| PATCH | `/api/v1/support-tickets/{id}/transition` | SupportTicketsController_transition | 200 | application/json |
| POST | `/api/v1/support-tickets/{id}/comments` | SupportTicketsController_comment | 201 | application/json |
| GET | `/api/v1/live` | HealthController_live | 200 | application/json |
| GET | `/api/v1/health` | HealthController_health | 200 | application/json |
| GET | `/api/v1/public/status` | HealthController_publicStatus | 200 | application/json |

## Chỉ mục tệp

Các tệp Git đang theo dõi, trừ ảnh và lockfile. Sau dấu · là tên được export, hoặc số ca kiểm thử.

### `.`

- [.gitignore](<../.gitignore>)
- [README.md](<../README.md>)
- [docker-compose.prod.yml](<../docker-compose.prod.yml>)
- [docker-compose.test.yml](<../docker-compose.test.yml>)
- [docker-compose.yml](<../docker-compose.yml>)
- [package.json](<../package.json>)

### `.github`

- [dependabot.yml](<../.github/dependabot.yml>)

### `.github/workflows`

- [ci-cd.yml](<../.github/workflows/ci-cd.yml>)

### `.husky`

- [commit-msg](<../.husky/commit-msg>)
- [pre-commit](<../.husky/pre-commit>)

### `contracts`

- [openapi.json](<../contracts/openapi.json>)

### `deploy`

- [.env.backup.example](<../deploy/.env.backup.example>)
- [.env.prod.example](<../deploy/.env.prod.example>)
- [backup.mjs](<../deploy/backup.mjs>) · TAG, DUMP, ROWS, COUNT_ROWS, backup
- [backup.test.mjs](<../deploy/backup.test.mjs>) · 6 it/test
- [check-dependencies.mjs](<../deploy/check-dependencies.mjs>) · ACCEPTED, unreviewed
- [check-dependencies.test.mjs](<../deploy/check-dependencies.test.mjs>) · 3 it/test
- [check-operations.sql](<../deploy/check-operations.sql>)
- [check-pilot.sql](<../deploy/check-pilot.sql>)
- [check-production.mjs](<../deploy/check-production.mjs>)
- [check-proxy.mjs](<../deploy/check-proxy.mjs>)
- [check-stack.mjs](<../deploy/check-stack.mjs>)
- [compose.test.mjs](<../deploy/compose.test.mjs>) · 5 it/test
- [drill-runtime.cjs](<../deploy/drill-runtime.cjs>)
- [environment.mjs](<../deploy/environment.mjs>) · readEnvironment, hasTelemetry, mailDisabled, environmentProblems
- [environment.test.mjs](<../deploy/environment.test.mjs>) · 5 it/test
- [fault-drill.cjs](<../deploy/fault-drill.cjs>)
- [mongo-init.js](<../deploy/mongo-init.js>)
- [publish.mjs](<../deploy/publish.mjs>) · pinned, publish
- [publish.test.mjs](<../deploy/publish.test.mjs>) · 5 it/test
- [release.mjs](<../deploy/release.mjs>) · components, releaseOverlay, commands
- [release.test.mjs](<../deploy/release.test.mjs>) · 5 it/test
- [restore-check.mjs](<../deploy/restore-check.mjs>) · restoreCheck
- [restore-pilot.mjs](<../deploy/restore-pilot.mjs>)
- [runtime-grants.sql](<../deploy/runtime-grants.sql>)
- [server.mjs](<../deploy/server.mjs>) · root, stateFolder, DATABASE, PSQL, compose, run, withFile, readJobSettings, recordSuccess, lastSuccess, ping, main
- [watch.mjs](<../deploy/watch.mjs>) · findProblems, nextMessages
- [watch.test.mjs](<../deploy/watch.test.mjs>) · 11 it/test

### `deploy/caddy`

- [Caddyfile](<../deploy/caddy/Caddyfile>)

### `deploy/systemd`

- [saas-backup.service](<../deploy/systemd/saas-backup.service>)
- [saas-backup.timer](<../deploy/systemd/saas-backup.timer>)
- [saas-restore-check.service](<../deploy/systemd/saas-restore-check.service>)
- [saas-restore-check.timer](<../deploy/systemd/saas-restore-check.timer>)
- [saas-watch.service](<../deploy/systemd/saas-watch.service>)
- [saas-watch.timer](<../deploy/systemd/saas-watch.timer>)

### `docs`

- [AI_PROJECT_PROMPT.md](<../docs/AI_PROJECT_PROMPT.md>)
- [AI_SOURCE_MAP.md](<../docs/AI_SOURCE_MAP.md>)
- [EMAIL_AND_ACCESS.md](<../docs/EMAIL_AND_ACCESS.md>)
- [PILOT_RUNBOOK.md](<../docs/PILOT_RUNBOOK.md>)
- [PRODUCTION_READINESS.md](<../docs/PRODUCTION_READINESS.md>)
- [deploy-vps.md](<../docs/deploy-vps.md>)
- [source-map.mjs](<../docs/source-map.mjs>)

### `docs/adr`

- [0001-modular-monolith-and-layering.md](<../docs/adr/0001-modular-monolith-and-layering.md>)
- [0002-prisma-migrations-and-driver-adapter.md](<../docs/adr/0002-prisma-migrations-and-driver-adapter.md>)
- [0003-security-baseline.md](<../docs/adr/0003-security-baseline.md>)
- [0004-gateway-data-plane.md](<../docs/adr/0004-gateway-data-plane.md>)
- [0005-nextjs-portal-and-api-contract.md](<../docs/adr/0005-nextjs-portal-and-api-contract.md>)
- [0006-billing-belongs-to-the-organization.md](<../docs/adr/0006-billing-belongs-to-the-organization.md>)
- [0007-five-languages.md](<../docs/adr/0007-five-languages.md>)
- [0008-billing-by-month-and-held-plan.md](<../docs/adr/0008-billing-by-month-and-held-plan.md>)

### `e2e`

- [.gitignore](<../e2e/.gitignore>)
- [.prettierrc](<../e2e/.prettierrc>)
- [local-stack.cjs](<../e2e/local-stack.cjs>)
- [package.json](<../e2e/package.json>)
- [pilot-usage.cjs](<../e2e/pilot-usage.cjs>)
- [playwright.config.ts](<../e2e/playwright.config.ts>)
- [tsconfig.json](<../e2e/tsconfig.json>)

### `e2e/tests`

- [access.spec.ts](<../e2e/tests/access.spec.ts>) · 4 it/test
- [administration.spec.ts](<../e2e/tests/administration.spec.ts>) · 3 it/test
- [api-gateway-flow.spec.ts](<../e2e/tests/api-gateway-flow.spec.ts>) · 5 it/test
- [env.ts](<../e2e/tests/env.ts>) · env, unique
- [i18n.spec.ts](<../e2e/tests/i18n.spec.ts>) · 2 it/test
- [mobile.spec.ts](<../e2e/tests/mobile.spec.ts>) · 1 it/test
- [plans-and-organizations.spec.ts](<../e2e/tests/plans-and-organizations.spec.ts>) · 3 it/test
- [portal.spec.ts](<../e2e/tests/portal.spec.ts>) · 10 it/test
- [recovery.spec.ts](<../e2e/tests/recovery.spec.ts>) · 4 it/test
- [reliability.spec.ts](<../e2e/tests/reliability.spec.ts>) · 5 it/test

### `loadtest`

- [README.md](<../loadtest/README.md>)
- [gateway.k6.js](<../loadtest/gateway.k6.js>)

### `nginx`

- [default.conf](<../nginx/default.conf>)

### `saas-api-platform-backend`

- [.dockerignore](<../saas-api-platform-backend/.dockerignore>)
- [.env.example](<../saas-api-platform-backend/.env.example>)
- [.lintstagedrc.json](<../saas-api-platform-backend/.lintstagedrc.json>)
- [.prettierrc](<../saas-api-platform-backend/.prettierrc>)
- [Dockerfile](<../saas-api-platform-backend/Dockerfile>)
- [README.md](<../saas-api-platform-backend/README.md>)
- [eslint.config.mjs](<../saas-api-platform-backend/eslint.config.mjs>)
- [nest-cli.json](<../saas-api-platform-backend/nest-cli.json>)
- [package.json](<../saas-api-platform-backend/package.json>)
- [tsconfig.build.json](<../saas-api-platform-backend/tsconfig.build.json>)
- [tsconfig.json](<../saas-api-platform-backend/tsconfig.json>)
- [tsconfig.seed.json](<../saas-api-platform-backend/tsconfig.seed.json>)

### `saas-api-platform-backend/prisma`

- [schema.prisma](<../saas-api-platform-backend/prisma/schema.prisma>)
- [seed.ts](<../saas-api-platform-backend/prisma/seed.ts>)

### `saas-api-platform-backend/prisma/migrations`

- [migration_lock.toml](<../saas-api-platform-backend/prisma/migrations/migration_lock.toml>)

### `saas-api-platform-backend/prisma/migrations/20261215000000_baseline`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261215000000_baseline/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261215010000_enums_and_cleanup`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261215010000_enums_and_cleanup/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261216000000_tenancy_upstream_apis_hashed_keys`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261216000000_tenancy_upstream_apis_hashed_keys/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261217000000_billing_belongs_to_organization`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261217000000_billing_belongs_to_organization/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261217100000_localized_notifications`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261217100000_localized_notifications/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261220000000_pilot`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261220000000_pilot/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261221000000_mail_delivery`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261221000000_mail_delivery/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261222000000_subscription_cancellation_and_coupon`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261222000000_subscription_cancellation_and_coupon/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261222100000_account_language_and_notification_email`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261222100000_account_language_and_notification_email/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261223000000_billing_terms_and_history`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261223000000_billing_terms_and_history/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261223010000_webhook_delivery`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261223010000_webhook_delivery/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261223020000_support_ticket_organization`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261223020000_support_ticket_organization/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261223030000_organization_status`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261223030000_organization_status/migration.sql>)

### `saas-api-platform-backend/prisma/migrations/20261228000000_oauth_accounts`

- [migration.sql](<../saas-api-platform-backend/prisma/migrations/20261228000000_oauth_accounts/migration.sql>)

### `saas-api-platform-backend/scripts`

- [export-openapi.ts](<../saas-api-platform-backend/scripts/export-openapi.ts>)
- [setup-gmail.ps1](<../saas-api-platform-backend/scripts/setup-gmail.ps1>)
- [verify-gmail.cjs](<../saas-api-platform-backend/scripts/verify-gmail.cjs>)

### `saas-api-platform-backend/src`

- [app.module.ts](<../saas-api-platform-backend/src/app.module.ts>) · AppModule
- [main.ts](<../saas-api-platform-backend/src/main.ts>) · configureApp

### `saas-api-platform-backend/src/config`

- [env.validation.ts](<../saas-api-platform-backend/src/config/env.validation.ts>) · envSchema, validateEnv
- [production.spec.ts](<../saas-api-platform-backend/src/config/production.spec.ts>) · 8 it/test

### `saas-api-platform-backend/src/modules/billing`

- [billing.module.ts](<../saas-api-platform-backend/src/modules/billing/billing.module.ts>) · BillingModule

### `saas-api-platform-backend/src/modules/billing/application`

- [billing.fields.ts](<../saas-api-platform-backend/src/modules/billing/application/billing.fields.ts>) · PRODUCT_FIELDS, COUPON_FIELDS, SUBSCRIPTION_FIELDS, INVOICE_FIELDS, ADMIN_SUBSCRIPTION_FIELDS, ADMIN_INVOICE_FIELDS
- [catalog.service.spec.ts](<../saas-api-platform-backend/src/modules/billing/application/catalog.service.spec.ts>) · 19 it/test
- [catalog.service.ts](<../saas-api-platform-backend/src/modules/billing/application/catalog.service.ts>) · CatalogService
- [invoice-pdf.ts](<../saas-api-platform-backend/src/modules/billing/application/invoice-pdf.ts>) · renderInvoicePdf
- [invoices.service.spec.ts](<../saas-api-platform-backend/src/modules/billing/application/invoices.service.spec.ts>) · 20 it/test
- [invoices.service.ts](<../saas-api-platform-backend/src/modules/billing/application/invoices.service.ts>) · NothingToInvoice, newInvoiceNumber, csvCell, InvoicesService
- [monthly-invoicer.spec.ts](<../saas-api-platform-backend/src/modules/billing/application/monthly-invoicer.spec.ts>) · 5 it/test
- [monthly-invoicer.ts](<../saas-api-platform-backend/src/modules/billing/application/monthly-invoicer.ts>) · MonthlyInvoicer
- [payments.service.spec.ts](<../saas-api-platform-backend/src/modules/billing/application/payments.service.spec.ts>) · 15 it/test
- [payments.service.ts](<../saas-api-platform-backend/src/modules/billing/application/payments.service.ts>) · PaymentsService
- [period-bill.ts](<../saas-api-platform-backend/src/modules/billing/application/period-bill.ts>) · organizationBill

### `saas-api-platform-backend/src/modules/billing/domain`

- [period-billing.spec.ts](<../saas-api-platform-backend/src/modules/billing/domain/period-billing.spec.ts>) · 7 it/test
- [period-billing.ts](<../saas-api-platform-backend/src/modules/billing/domain/period-billing.ts>) · VAT_RATE, usageSpans, billPeriod
- [pricing.rules.spec.ts](<../saas-api-platform-backend/src/modules/billing/domain/pricing.rules.spec.ts>) · 5 it/test
- [pricing.rules.ts](<../saas-api-platform-backend/src/modules/billing/domain/pricing.rules.ts>) · cents, INCLUDED_MONTHLY_REQUESTS, USAGE_TIERS, billingPeriodStart, currentBillingPeriod, USAGE_SETTLE_MS, closedBillingPeriod, savedCoupon, PricingRules
- [vietqr.rules.spec.ts](<../saas-api-platform-backend/src/modules/billing/domain/vietqr.rules.spec.ts>) · 4 it/test
- [vietqr.rules.ts](<../saas-api-platform-backend/src/modules/billing/domain/vietqr.rules.ts>) · VietQrRules

### `saas-api-platform-backend/src/modules/billing/presentation/http`

- [billing.controllers.ts](<../saas-api-platform-backend/src/modules/billing/presentation/http/billing.controllers.ts>) · BillingEngineController, ProductsController, SubscriptionsController, CouponsController, InvoicesController, PaymentsController

### `saas-api-platform-backend/src/modules/billing/presentation/http/dto`

- [billing.dto.ts](<../saas-api-platform-backend/src/modules/billing/presentation/http/dto/billing.dto.ts>) · PLAN_TYPES, SUBSCRIPTION_STATUSES, INVOICE_STATUSES, PAYMENT_STATUSES, ListSubscriptionsQuery, ListInvoicesQuery, CancelInvoiceDto, ListPaymentsQuery, ResolvePaymentDto, CalculateQuoteDto, SubscribeDto, UpsertProductDto, CreateCouponDto, ValidateCouponDto, VietQrCallbackDto
- [billing.responses.ts](<../saas-api-platform-backend/src/modules/billing/presentation/http/dto/billing.responses.ts>) · PlanResponse, UsageTierResponse, ProductResponse, TierLineResponse, QuoteResponse, PublicUserResponse, SubscriptionResponse, InvoiceLineResponse, InvoiceBreakdownResponse, InvoiceEstimateResponse, InvoiceResponse, CustomerOrganizationResponse, AdminSubscriptionResponse, AdminInvoiceResponse, VietQrResponse, BillingOptionsResponse, CouponCheckResponse, CouponResponse, PaymentInvoiceResponse, AdminPaymentResponse, DailyUsageResponse, SettlementResponse

### `saas-api-platform-backend/src/modules/billing/presentation/http/guards`

- [payment-signature.guard.ts](<../saas-api-platform-backend/src/modules/billing/presentation/http/guards/payment-signature.guard.ts>) · PaymentSignatureGuard

### `saas-api-platform-backend/src/modules/gateway`

- [gateway.module.ts](<../saas-api-platform-backend/src/modules/gateway/gateway.module.ts>) · GatewayModule

### `saas-api-platform-backend/src/modules/gateway/application`

- [api-keys.service.spec.ts](<../saas-api-platform-backend/src/modules/gateway/application/api-keys.service.spec.ts>) · 8 it/test
- [api-keys.service.ts](<../saas-api-platform-backend/src/modules/gateway/application/api-keys.service.ts>) · ApiKeysService
- [gateway-policies.service.ts](<../saas-api-platform-backend/src/modules/gateway/application/gateway-policies.service.ts>) · GatewayPoliciesService
- [ports.ts](<../saas-api-platform-backend/src/modules/gateway/application/ports.ts>) · RATE_LIMITER, UPSTREAM_CLIENT, UpstreamError
- [proxy.service.spec.ts](<../saas-api-platform-backend/src/modules/gateway/application/proxy.service.spec.ts>) · 38 it/test
- [proxy.service.ts](<../saas-api-platform-backend/src/modules/gateway/application/proxy.service.ts>) · CIRCUIT_BREAKERS, ProxyService
- [upstream-apis.service.ts](<../saas-api-platform-backend/src/modules/gateway/application/upstream-apis.service.ts>) · UpstreamApisService
- [usage-reconciler.service.spec.ts](<../saas-api-platform-backend/src/modules/gateway/application/usage-reconciler.service.spec.ts>) · 3 it/test
- [usage-reconciler.service.ts](<../saas-api-platform-backend/src/modules/gateway/application/usage-reconciler.service.ts>) · UsageReconciler
- [usage-recorder.service.spec.ts](<../saas-api-platform-backend/src/modules/gateway/application/usage-recorder.service.spec.ts>) · 12 it/test
- [usage-recorder.service.ts](<../saas-api-platform-backend/src/modules/gateway/application/usage-recorder.service.ts>) · UsageRecorder
- [usage.service.ts](<../saas-api-platform-backend/src/modules/gateway/application/usage.service.ts>) · UsageService

### `saas-api-platform-backend/src/modules/gateway/domain`

- [api-key.rules.ts](<../saas-api-platform-backend/src/modules/gateway/domain/api-key.rules.ts>) · ApiKeyRules
- [cidr-matcher.rules.spec.ts](<../saas-api-platform-backend/src/modules/gateway/domain/cidr-matcher.rules.spec.ts>) · 4 it/test
- [cidr-matcher.rules.ts](<../saas-api-platform-backend/src/modules/gateway/domain/cidr-matcher.rules.ts>) · CidrMatcherRules
- [circuit-breaker.spec.ts](<../saas-api-platform-backend/src/modules/gateway/domain/circuit-breaker.spec.ts>) · 8 it/test
- [circuit-breaker.ts](<../saas-api-platform-backend/src/modules/gateway/domain/circuit-breaker.ts>) · CircuitBreaker, CircuitBreakerRegistry
- [gateway-rules.spec.ts](<../saas-api-platform-backend/src/modules/gateway/domain/gateway-rules.spec.ts>) · 12 it/test
- [mask-response.spec.ts](<../saas-api-platform-backend/src/modules/gateway/domain/mask-response.spec.ts>) · 7 it/test
- [mask-response.ts](<../saas-api-platform-backend/src/modules/gateway/domain/mask-response.ts>) · previewMask, maskResponse
- [path.rules.ts](<../saas-api-platform-backend/src/modules/gateway/domain/path.rules.ts>) · InvalidPathError, normalizeProxyPath, buildUpstreamUrl, matchesPathPattern, pickPolicy
- [token-bucket.rules.ts](<../saas-api-platform-backend/src/modules/gateway/domain/token-bucket.rules.ts>) · bucketForLimit, takeToken

### `saas-api-platform-backend/src/modules/gateway/infrastructure`

- [gateway-config.repository.ts](<../saas-api-platform-backend/src/modules/gateway/infrastructure/gateway-config.repository.ts>) · GatewayConfigRepository
- [redis-token-bucket.limiter.spec.ts](<../saas-api-platform-backend/src/modules/gateway/infrastructure/redis-token-bucket.limiter.spec.ts>) · 2 it/test
- [redis-token-bucket.limiter.ts](<../saas-api-platform-backend/src/modules/gateway/infrastructure/redis-token-bucket.limiter.ts>) · TOKEN_BUCKET_LUA, RedisTokenBucketLimiter
- [undici-upstream.client.ts](<../saas-api-platform-backend/src/modules/gateway/infrastructure/undici-upstream.client.ts>) · UndiciUpstreamClient

### `saas-api-platform-backend/src/modules/gateway/presentation/http`

- [gateway-control.controllers.ts](<../saas-api-platform-backend/src/modules/gateway/presentation/http/gateway-control.controllers.ts>) · UpstreamApisController, ApiKeysController, FirewallController, PlatformFirewallController, EndpointPoliciesController, UsageController
- [gateway-proxy.controller.ts](<../saas-api-platform-backend/src/modules/gateway/presentation/http/gateway-proxy.controller.ts>) · GatewayProxyController

### `saas-api-platform-backend/src/modules/gateway/presentation/http/dto`

- [gateway.dto.spec.ts](<../saas-api-platform-backend/src/modules/gateway/presentation/http/dto/gateway.dto.spec.ts>) · 6 it/test
- [gateway.dto.ts](<../saas-api-platform-backend/src/modules/gateway/presentation/http/dto/gateway.dto.ts>) · CreateUpstreamApiDto, UpdateUpstreamApiDto, CreateApiKeyDto, UpdateApiKeyDto, CreateFirewallRuleDto, CreateEndpointPolicyDto, ListPoliciesQuery, MaskPreviewDto
- [gateway.responses.ts](<../saas-api-platform-backend/src/modules/gateway/presentation/http/dto/gateway.responses.ts>) · ApiKeyResponse, CreatedApiKeyResponse, UpstreamApiResponse, UpstreamApiListItemResponse, FirewallRuleResponse, EndpointPolicyResponse, PolicyApiResponse, EndpointPolicyListItemResponse, MaskPreviewResponse, ApiUsageResponse, UsageSummaryResponse

### `saas-api-platform-backend/src/modules/health`

- [health.controller.spec.ts](<../saas-api-platform-backend/src/modules/health/health.controller.spec.ts>) · 5 it/test
- [health.controller.ts](<../saas-api-platform-backend/src/modules/health/health.controller.ts>) · HealthController
- [health.module.ts](<../saas-api-platform-backend/src/modules/health/health.module.ts>) · HealthModule
- [health.responses.ts](<../saas-api-platform-backend/src/modules/health/health.responses.ts>) · COMPONENT_STATUSES, OVERALL_STATUSES, ServiceStatusResponse, LivenessResponse, ReadinessResponse, PublicStatusResponse

### `saas-api-platform-backend/src/modules/identity`

- [identity.module.ts](<../saas-api-platform-backend/src/modules/identity/identity.module.ts>) · IdentityModule

### `saas-api-platform-backend/src/modules/identity/application`

- [auth.service.spec.ts](<../saas-api-platform-backend/src/modules/identity/application/auth.service.spec.ts>) · 22 it/test
- [auth.service.ts](<../saas-api-platform-backend/src/modules/identity/application/auth.service.ts>) · BCRYPT_COST, makeOrgSlug, AuthService
- [email-actions.service.ts](<../saas-api-platform-backend/src/modules/identity/application/email-actions.service.ts>) · EmailActions
- [login-attempts.service.spec.ts](<../saas-api-platform-backend/src/modules/identity/application/login-attempts.service.spec.ts>) · 5 it/test
- [login-attempts.service.ts](<../saas-api-platform-backend/src/modules/identity/application/login-attempts.service.ts>) · LoginAttempts
- [oauth.service.ts](<../saas-api-platform-backend/src/modules/identity/application/oauth.service.ts>) · OAuthService
- [organizations.service.ts](<../saas-api-platform-backend/src/modules/identity/application/organizations.service.ts>) · OrganizationsService
- [users.service.spec.ts](<../saas-api-platform-backend/src/modules/identity/application/users.service.spec.ts>) · 5 it/test
- [users.service.ts](<../saas-api-platform-backend/src/modules/identity/application/users.service.ts>) · toPublicUser, UsersService

### `saas-api-platform-backend/src/modules/identity/domain`

- [oauth.ts](<../saas-api-platform-backend/src/modules/identity/domain/oauth.ts>) · OAUTH_PROVIDERS, OAuthRefused

### `saas-api-platform-backend/src/modules/identity/infrastructure`

- [gmail-delivery.spec.ts](<../saas-api-platform-backend/src/modules/identity/infrastructure/gmail-delivery.spec.ts>) · 11 it/test
- [gmail-delivery.ts](<../saas-api-platform-backend/src/modules/identity/infrastructure/gmail-delivery.ts>) · GmailDelivery
- [notification-mailer.spec.ts](<../saas-api-platform-backend/src/modules/identity/infrastructure/notification-mailer.spec.ts>) · 6 it/test
- [notification-mailer.ts](<../saas-api-platform-backend/src/modules/identity/infrastructure/notification-mailer.ts>) · NotificationMailer
- [oauth-clients.ts](<../saas-api-platform-backend/src/modules/identity/infrastructure/oauth-clients.ts>) · OAuthClients
- [refresh-token.store.spec.ts](<../saas-api-platform-backend/src/modules/identity/infrastructure/refresh-token.store.spec.ts>) · 7 it/test
- [refresh-token.store.ts](<../saas-api-platform-backend/src/modules/identity/infrastructure/refresh-token.store.ts>) · RefreshTokenError, RefreshTokenStore

### `saas-api-platform-backend/src/modules/identity/presentation/http`

- [auth.controller.ts](<../saas-api-platform-backend/src/modules/identity/presentation/http/auth.controller.ts>) · REFRESH_COOKIE, refreshCookieOptions, AuthController
- [oauth.controller.ts](<../saas-api-platform-backend/src/modules/identity/presentation/http/oauth.controller.ts>) · OAuthController
- [organizations.controller.ts](<../saas-api-platform-backend/src/modules/identity/presentation/http/organizations.controller.ts>) · OrganizationsController, AdminOrganizationsController, TeamsController
- [users.controller.ts](<../saas-api-platform-backend/src/modules/identity/presentation/http/users.controller.ts>) · UsersController

### `saas-api-platform-backend/src/modules/identity/presentation/http/dto`

- [auth.dto.ts](<../saas-api-platform-backend/src/modules/identity/presentation/http/dto/auth.dto.ts>) · PASSWORD_RULE, PASSWORD_MESSAGE, ActionTokenDto, ResetDto, RecoveryDto, RegisterDto, ChangePasswordDto, LoginDto
- [auth.responses.ts](<../saas-api-platform-backend/src/modules/identity/presentation/http/dto/auth.responses.ts>) · OrganizationSummaryResponse, AuthSessionResponse, OAuthProvidersResponse, SessionClaimsResponse
- [organization.dto.ts](<../saas-api-platform-backend/src/modules/identity/presentation/http/dto/organization.dto.ts>) · CreateOrganizationDto, RenameOrganizationDto, TransferOwnershipDto, ListOrganizationsQuery, SetOrganizationStatusDto, SwitchOrganizationDto, InviteMemberDto, UpdateMemberRoleDto
- [organization.responses.ts](<../saas-api-platform-backend/src/modules/identity/presentation/http/dto/organization.responses.ts>) · MyOrganizationResponse, MemberUserResponse, TeamMemberResponse, TeamResponse, AdminOrganizationResponse
- [user.dto.ts](<../saas-api-platform-backend/src/modules/identity/presentation/http/dto/user.dto.ts>) · UpdateProfileDto, ListUsersQuery, SetUserStatusDto
- [user.responses.ts](<../saas-api-platform-backend/src/modules/identity/presentation/http/dto/user.responses.ts>) · UserResponse

### `saas-api-platform-backend/src/modules/observability`

- [observability.module.ts](<../saas-api-platform-backend/src/modules/observability/observability.module.ts>) · ObservabilityModule

### `saas-api-platform-backend/src/modules/observability/application`

- [alerts-notifications.service.spec.ts](<../saas-api-platform-backend/src/modules/observability/application/alerts-notifications.service.spec.ts>) · 4 it/test
- [alerts-notifications.service.ts](<../saas-api-platform-backend/src/modules/observability/application/alerts-notifications.service.ts>) · AlertsService, NotificationsService, AuditLogService
- [analytics.service.spec.ts](<../saas-api-platform-backend/src/modules/observability/application/analytics.service.spec.ts>) · 4 it/test
- [analytics.service.ts](<../saas-api-platform-backend/src/modules/observability/application/analytics.service.ts>) · AnalyticsService
- [dashboard.service.ts](<../saas-api-platform-backend/src/modules/observability/application/dashboard.service.ts>) · DashboardService
- [log-retention.service.spec.ts](<../saas-api-platform-backend/src/modules/observability/application/log-retention.service.spec.ts>) · 4 it/test
- [log-retention.service.ts](<../saas-api-platform-backend/src/modules/observability/application/log-retention.service.ts>) · LogRetention
- [usage-alert-evaluator.spec.ts](<../saas-api-platform-backend/src/modules/observability/application/usage-alert-evaluator.spec.ts>) · 6 it/test
- [usage-alert-evaluator.ts](<../saas-api-platform-backend/src/modules/observability/application/usage-alert-evaluator.ts>) · UsageAlertEvaluator

### `saas-api-platform-backend/src/modules/observability/domain`

- [usage-alert.rules.spec.ts](<../saas-api-platform-backend/src/modules/observability/domain/usage-alert.rules.spec.ts>) · 6 it/test
- [usage-alert.rules.ts](<../saas-api-platform-backend/src/modules/observability/domain/usage-alert.rules.ts>) · usagePercent, shouldNotify

### `saas-api-platform-backend/src/modules/observability/presentation/http`

- [observability.controllers.ts](<../saas-api-platform-backend/src/modules/observability/presentation/http/observability.controllers.ts>) · AnalyticsController, TracesController, DashboardsController, AlertsController, NotificationsController, AuditLogsController

### `saas-api-platform-backend/src/modules/observability/presentation/http/dto`

- [observability.dto.ts](<../saas-api-platform-backend/src/modules/observability/presentation/http/dto/observability.dto.ts>) · ALERT_CHANNELS, ListAuditLogsQuery, TRACE_OUTCOMES, ListTracesQuery, CreateUsageAlertDto, DetectAnomaliesDto
- [observability.responses.ts](<../saas-api-platform-backend/src/modules/observability/presentation/http/dto/observability.responses.ts>) · TrafficHourResponse, EndpointTrafficResponse, AnalyticsOverviewResponse, EndpointTelemetryResponse, StatusCountResponse, TelemetrySummaryResponse, LatencySpikeResponse, LatencyAnomalyResponse, RequestTraceResponse, TraceSpanResponse, TraceWaterfallResponse, AdminDashboardResponse, DashboardPlanResponse, DashboardSubscriptionResponse, DashboardInvoiceResponse, DeveloperDashboardResponse, UsageAlertResponse, NotificationResponse, UnreadCountResponse, AuditLogResponse

### `saas-api-platform-backend/src/modules/observability/telemetry`

- [telemetry-mongo.service.spec.ts](<../saas-api-platform-backend/src/modules/observability/telemetry/telemetry-mongo.service.spec.ts>) · 2 it/test
- [telemetry-mongo.service.ts](<../saas-api-platform-backend/src/modules/observability/telemetry/telemetry-mongo.service.ts>) · TelemetryMongoService

### `saas-api-platform-backend/src/modules/observability/telemetry/domain`

- [anomaly-detector.rules.spec.ts](<../saas-api-platform-backend/src/modules/observability/telemetry/domain/anomaly-detector.rules.spec.ts>) · 1 it/test
- [anomaly-detector.rules.ts](<../saas-api-platform-backend/src/modules/observability/telemetry/domain/anomaly-detector.rules.ts>) · AnomalyDetectorRules

### `saas-api-platform-backend/src/modules/observability/telemetry/schemas`

- [gateway-event-log.schema.ts](<../saas-api-platform-backend/src/modules/observability/telemetry/schemas/gateway-event-log.schema.ts>) · GatewayEventLog, gatewayEventLogSchema

### `saas-api-platform-backend/src/modules/support`

- [support.module.ts](<../saas-api-platform-backend/src/modules/support/support.module.ts>) · SupportModule

### `saas-api-platform-backend/src/modules/support/application/ports`

- [support-ticket.repository.port.ts](<../saas-api-platform-backend/src/modules/support/application/ports/support-ticket.repository.port.ts>) · SUPPORT_TICKET_REPOSITORY

### `saas-api-platform-backend/src/modules/support/application/use-cases`

- [support-ticket.use-cases.spec.ts](<../saas-api-platform-backend/src/modules/support/application/use-cases/support-ticket.use-cases.spec.ts>) · 22 it/test
- [support-ticket.use-cases.ts](<../saas-api-platform-backend/src/modules/support/application/use-cases/support-ticket.use-cases.ts>) · isSupportStaff, CreateSupportTicketUseCase, TransitionTicketStatusUseCase, ListSupportTicketsUseCase, AddTicketCommentUseCase

### `saas-api-platform-backend/src/modules/support/domain`

- [support-ticket.entity.ts](<../saas-api-platform-backend/src/modules/support/domain/support-ticket.entity.ts>) · TICKET_PRIORITIES, TICKET_STATUSES
- [ticket-sla.rules.spec.ts](<../saas-api-platform-backend/src/modules/support/domain/ticket-sla.rules.spec.ts>) · 4 it/test
- [ticket-sla.rules.ts](<../saas-api-platform-backend/src/modules/support/domain/ticket-sla.rules.ts>) · TicketSlaRules

### `saas-api-platform-backend/src/modules/support/infrastructure/persistence`

- [prisma-support-ticket.repository.ts](<../saas-api-platform-backend/src/modules/support/infrastructure/persistence/prisma-support-ticket.repository.ts>) · PrismaSupportTicketRepository

### `saas-api-platform-backend/src/modules/support/presentation/http`

- [support-tickets.controller.ts](<../saas-api-platform-backend/src/modules/support/presentation/http/support-tickets.controller.ts>) · SupportTicketsController

### `saas-api-platform-backend/src/modules/support/presentation/http/dto`

- [support-ticket.request.ts](<../saas-api-platform-backend/src/modules/support/presentation/http/dto/support-ticket.request.ts>) · CreateSupportTicketRequest, TransitionTicketStatusRequest, AddTicketCommentRequest, ListSupportTicketsQuery
- [support-ticket.responses.ts](<../saas-api-platform-backend/src/modules/support/presentation/http/dto/support-ticket.responses.ts>) · TicketCommentResponse, SupportTicketResponse, SupportTicketPageResponse

### `saas-api-platform-backend/src/modules/webhooks`

- [webhooks.module.ts](<../saas-api-platform-backend/src/modules/webhooks/webhooks.module.ts>) · WebhooksModule

### `saas-api-platform-backend/src/modules/webhooks/application`

- [webhooks.service.spec.ts](<../saas-api-platform-backend/src/modules/webhooks/application/webhooks.service.spec.ts>) · 18 it/test
- [webhooks.service.ts](<../saas-api-platform-backend/src/modules/webhooks/application/webhooks.service.ts>) · WebhooksService

### `saas-api-platform-backend/src/modules/webhooks/domain`

- [webhook-events.spec.ts](<../saas-api-platform-backend/src/modules/webhooks/domain/webhook-events.spec.ts>) · 5 it/test
- [webhook-events.ts](<../saas-api-platform-backend/src/modules/webhooks/domain/webhook-events.ts>) · WEBHOOK_EVENTS, EVENT_LIST_PATTERN, normalizeEvents, subscribesTo, MAX_ATTEMPTS, retryDelay

### `saas-api-platform-backend/src/modules/webhooks/infrastructure`

- [webhook-dispatcher.spec.ts](<../saas-api-platform-backend/src/modules/webhooks/infrastructure/webhook-dispatcher.spec.ts>) · 4 it/test
- [webhook-dispatcher.ts](<../saas-api-platform-backend/src/modules/webhooks/infrastructure/webhook-dispatcher.ts>) · DELIVERY_FIELDS, signWebhook, WebhookDispatcher

### `saas-api-platform-backend/src/modules/webhooks/presentation/http`

- [webhooks.controller.ts](<../saas-api-platform-backend/src/modules/webhooks/presentation/http/webhooks.controller.ts>) · WebhooksController

### `saas-api-platform-backend/src/modules/webhooks/presentation/http/dto`

- [webhook.dto.ts](<../saas-api-platform-backend/src/modules/webhooks/presentation/http/dto/webhook.dto.ts>) · CreateWebhookDto, UpdateWebhookDto
- [webhook.responses.ts](<../saas-api-platform-backend/src/modules/webhooks/presentation/http/dto/webhook.responses.ts>) · WebhookEndpointResponse, WebhookListItemResponse, WebhookWithSecretResponse, WebhookDeliveryLogResponse, FailedDeliveryResponse, ReplayResponse

### `saas-api-platform-backend/src/operations`

- [admin-access.ts](<../saas-api-platform-backend/src/operations/admin-access.ts>) · changeAdmin
- [review-period.ts](<../saas-api-platform-backend/src/operations/review-period.ts>) · closedPeriod, reviewPeriod

### `saas-api-platform-backend/src/shared`

- [shared.module.ts](<../saas-api-platform-backend/src/shared/shared.module.ts>) · SharedModule

### `saas-api-platform-backend/src/shared/audit`

- [audit-actions.ts](<../saas-api-platform-backend/src/shared/audit/audit-actions.ts>) · AUDIT_ACTIONS
- [audit.service.ts](<../saas-api-platform-backend/src/shared/audit/audit.service.ts>) · AuditService

### `saas-api-platform-backend/src/shared/auth`

- [admin-mfa.ts](<../saas-api-platform-backend/src/shared/auth/admin-mfa.ts>) · adminKeys, requireCurrentFactor, verifyAdminFactor
- [auth-user.ts](<../saas-api-platform-backend/src/shared/auth/auth-user.ts>)
- [decorators.ts](<../saas-api-platform-backend/src/shared/auth/decorators.ts>) · IS_PUBLIC_KEY, ROLES_KEY, PERMISSIONS_KEY, Public, Roles, RequirePermission, CurrentUser
- [guards.spec.ts](<../saas-api-platform-backend/src/shared/auth/guards.spec.ts>) · 7 it/test
- [guards.ts](<../saas-api-platform-backend/src/shared/auth/guards.ts>) · JwtAuthGuard, RolesGuard, PermissionsGuard
- [jwt.strategy.ts](<../saas-api-platform-backend/src/shared/auth/jwt.strategy.ts>) · JwtStrategy
- [permissions.spec.ts](<../saas-api-platform-backend/src/shared/auth/permissions.spec.ts>) · 6 it/test
- [permissions.ts](<../saas-api-platform-backend/src/shared/auth/permissions.ts>) · ORG_PERMISSIONS, PLATFORM_PERMISSIONS, ROLE_PERMISSIONS, permissionsFor, hasPermissions

### `saas-api-platform-backend/src/shared/background`

- [background-tasks.service.spec.ts](<../saas-api-platform-backend/src/shared/background/background-tasks.service.spec.ts>) · 2 it/test
- [background-tasks.service.ts](<../saas-api-platform-backend/src/shared/background/background-tasks.service.ts>) · BackgroundTasks

### `saas-api-platform-backend/src/shared/http`

- [api-response.spec.ts](<../saas-api-platform-backend/src/shared/http/api-response.spec.ts>) · 3 it/test
- [api-response.ts](<../saas-api-platform-backend/src/shared/http/api-response.ts>) · normalizeJson, ok, toPageResponse
- [app-exception.ts](<../saas-api-platform-backend/src/shared/http/app-exception.ts>) · AppException
- [openapi.ts](<../saas-api-platform-backend/src/shared/http/openapi.ts>) · ApiEnvelopeDto, PageDto, ApiOkEnvelope, ApiOkMessage, ApiOkFile, buildOpenApiDocument
- [pagination.dto.ts](<../saas-api-platform-backend/src/shared/http/pagination.dto.ts>) · PaginationQueryDto
- [problem-details.filter.spec.ts](<../saas-api-platform-backend/src/shared/http/problem-details.filter.spec.ts>) · 11 it/test
- [problem-details.filter.ts](<../saas-api-platform-backend/src/shared/http/problem-details.filter.ts>) · ProblemDetailsFilter
- [request-context.middleware.ts](<../saas-api-platform-backend/src/shared/http/request-context.middleware.ts>) · RequestContextMiddleware
- [request-context.ts](<../saas-api-platform-backend/src/shared/http/request-context.ts>) · RequestContext
- [validation.ts](<../saas-api-platform-backend/src/shared/http/validation.ts>) · Optional, AppValidationPipe

### `saas-api-platform-backend/src/shared/i18n`

- [i18n.service.ts](<../saas-api-platform-backend/src/shared/i18n/i18n.service.ts>) · I18nService
- [locales.spec.ts](<../saas-api-platform-backend/src/shared/i18n/locales.spec.ts>) · 1 it/test
- [locales.ts](<../saas-api-platform-backend/src/shared/i18n/locales.ts>) · SUPPORTED_LOCALES, DEFAULT_LOCALE, isLocale, resolveLocale
- [notifications.ts](<../saas-api-platform-backend/src/shared/i18n/notifications.ts>) · notificationPage, isEmailed, notificationContent, localizeNotification
- [translate.spec.ts](<../saas-api-platform-backend/src/shared/i18n/translate.spec.ts>) · 10 it/test
- [translate.ts](<../saas-api-platform-backend/src/shared/i18n/translate.ts>) · CATALOGS, t

### `saas-api-platform-backend/src/shared/i18n/messages`

- [en.ts](<../saas-api-platform-backend/src/shared/i18n/messages/en.ts>) · en
- [ja.ts](<../saas-api-platform-backend/src/shared/i18n/messages/ja.ts>) · ja
- [ko.ts](<../saas-api-platform-backend/src/shared/i18n/messages/ko.ts>) · ko
- [vi.ts](<../saas-api-platform-backend/src/shared/i18n/messages/vi.ts>) · vi
- [zh.ts](<../saas-api-platform-backend/src/shared/i18n/messages/zh.ts>) · zh

### `saas-api-platform-backend/src/shared/logger`

- [winston.logger.spec.ts](<../saas-api-platform-backend/src/shared/logger/winston.logger.spec.ts>) · 2 it/test
- [winston.logger.ts](<../saas-api-platform-backend/src/shared/logger/winston.logger.ts>) · AppWinstonLogger

### `saas-api-platform-backend/src/shared/net`

- [ip-ranges.spec.ts](<../saas-api-platform-backend/src/shared/net/ip-ranges.spec.ts>) · 6 it/test
- [ip-ranges.ts](<../saas-api-platform-backend/src/shared/net/ip-ranges.ts>) · parseIp, parseCidr, inCidr, isPrivateIp
- [safe-http.spec.ts](<../saas-api-platform-backend/src/shared/net/safe-http.spec.ts>) · 6 it/test
- [safe-http.ts](<../saas-api-platform-backend/src/shared/net/safe-http.ts>) · UnsafeDestinationError, parseHostList, assertSafeUrl, createSafeAgent

### `saas-api-platform-backend/src/shared/prisma`

- [customer-search.ts](<../saas-api-platform-backend/src/shared/prisma/customer-search.ts>) · customerMatches
- [pg-adapter.ts](<../saas-api-platform-backend/src/shared/prisma/pg-adapter.ts>) · pgAdapter
- [prisma.service.ts](<../saas-api-platform-backend/src/shared/prisma/prisma.service.ts>) · PrismaService

### `saas-api-platform-backend/src/shared/realtime`

- [notifier.service.ts](<../saas-api-platform-backend/src/shared/realtime/notifier.service.ts>) · NotifierService
- [realtime.gateway.ts](<../saas-api-platform-backend/src/shared/realtime/realtime.gateway.ts>) · RealtimeGateway

### `saas-api-platform-backend/src/shared/redis`

- [redis.service.spec.ts](<../saas-api-platform-backend/src/shared/redis/redis.service.spec.ts>) · 2 it/test
- [redis.service.ts](<../saas-api-platform-backend/src/shared/redis/redis.service.ts>) · RedisService, CacheRedisService

### `saas-api-platform-backend/src/shared/utils`

- [crypto.util.spec.ts](<../saas-api-platform-backend/src/shared/utils/crypto.util.spec.ts>) · 5 it/test
- [crypto.util.ts](<../saas-api-platform-backend/src/shared/utils/crypto.util.ts>) · generateSecretKey, maskApiKey, signHmacSha256, maskPiiData
- [secret-box.spec.ts](<../saas-api-platform-backend/src/shared/utils/secret-box.spec.ts>) · 3 it/test
- [secret-box.ts](<../saas-api-platform-backend/src/shared/utils/secret-box.ts>) · SecretBox

### `saas-api-platform-backend/test`

- [bootstrap.e2e-spec.ts](<../saas-api-platform-backend/test/bootstrap.e2e-spec.ts>)
- [contract-check.ts](<../saas-api-platform-backend/test/contract-check.ts>) · takeContractProblems, comparedAnswers, checkContract
- [contract-setup.ts](<../saas-api-platform-backend/test/contract-setup.ts>)
- [contract.e2e-spec.ts](<../saas-api-platform-backend/test/contract.e2e-spec.ts>)
- [database-safety.ts](<../saas-api-platform-backend/test/database-safety.ts>) · assertTestDatabase
- [foundation.e2e-spec.ts](<../saas-api-platform-backend/test/foundation.e2e-spec.ts>)
- [gateway.e2e-spec.ts](<../saas-api-platform-backend/test/gateway.e2e-spec.ts>)
- [global-setup.ts](<../saas-api-platform-backend/test/global-setup.ts>) · globalSetup
- [helpers.ts](<../saas-api-platform-backend/test/helpers.ts>) · createTestApp, resetDatabase, subscribedLastMonth, registerAndLogin, createAdminAndLogin
- [isolation.e2e-spec.ts](<../saas-api-platform-backend/test/isolation.e2e-spec.ts>)
- [jest-e2e.json](<../saas-api-platform-backend/test/jest-e2e.json>)
- [oauth.e2e-spec.ts](<../saas-api-platform-backend/test/oauth.e2e-spec.ts>)
- [period.e2e-spec.ts](<../saas-api-platform-backend/test/period.e2e-spec.ts>)
- [runtime-role.e2e-spec.ts](<../saas-api-platform-backend/test/runtime-role.e2e-spec.ts>)
- [test-env.ts](<../saas-api-platform-backend/test/test-env.ts>)
- [upstream-stub.ts](<../saas-api-platform-backend/test/upstream-stub.ts>) · startUpstreamStub

### `saas-api-platform-frontend`

- [.dockerignore](<../saas-api-platform-frontend/.dockerignore>)
- [.lintstagedrc.json](<../saas-api-platform-frontend/.lintstagedrc.json>)
- [.prettierrc](<../saas-api-platform-frontend/.prettierrc>)
- [Dockerfile](<../saas-api-platform-frontend/Dockerfile>)
- [README.md](<../saas-api-platform-frontend/README.md>)
- [angular.json](<../saas-api-platform-frontend/angular.json>)
- [eslint.config.js](<../saas-api-platform-frontend/eslint.config.js>)
- [jest.config.js](<../saas-api-platform-frontend/jest.config.js>)
- [nginx.conf](<../saas-api-platform-frontend/nginx.conf>)
- [package.json](<../saas-api-platform-frontend/package.json>)
- [setup-jest.ts](<../saas-api-platform-frontend/setup-jest.ts>)
- [tailwind.config.js](<../saas-api-platform-frontend/tailwind.config.js>)
- [tsconfig.app.json](<../saas-api-platform-frontend/tsconfig.app.json>)
- [tsconfig.json](<../saas-api-platform-frontend/tsconfig.json>)
- [tsconfig.spec.json](<../saas-api-platform-frontend/tsconfig.spec.json>)

### `saas-api-platform-frontend/src`

- [_access.scss](<../saas-api-platform-frontend/src/_access.scss>)
- [index.html](<../saas-api-platform-frontend/src/index.html>)
- [main.ts](<../saas-api-platform-frontend/src/main.ts>)
- [styles.scss](<../saas-api-platform-frontend/src/styles.scss>)

### `saas-api-platform-frontend/src/app`

- [app.component.ts](<../saas-api-platform-frontend/src/app/app.component.ts>) · AppComponent
- [app.config.ts](<../saas-api-platform-frontend/src/app/app.config.ts>) · appConfig
- [app.routes.ts](<../saas-api-platform-frontend/src/app/app.routes.ts>) · routes

### `saas-api-platform-frontend/src/app/core/api`

- [index.ts](<../saas-api-platform-frontend/src/app/core/api/index.ts>)
- [schema.d.ts](<../saas-api-platform-frontend/src/app/core/api/schema.d.ts>)

### `saas-api-platform-frontend/src/app/core/components`

- [brand.component.ts](<../saas-api-platform-frontend/src/app/core/components/brand.component.ts>) · BrandComponent
- [confirm-dialog.component.ts](<../saas-api-platform-frontend/src/app/core/components/confirm-dialog.component.ts>) · ConfirmDialogComponent
- [dialog.component.spec.ts](<../saas-api-platform-frontend/src/app/core/components/dialog.component.spec.ts>) · 6 it/test
- [dialog.component.ts](<../saas-api-platform-frontend/src/app/core/components/dialog.component.ts>) · DialogComponent
- [hint.component.spec.ts](<../saas-api-platform-frontend/src/app/core/components/hint.component.spec.ts>) · 3 it/test
- [hint.component.ts](<../saas-api-platform-frontend/src/app/core/components/hint.component.ts>) · HintComponent
- [icon.component.ts](<../saas-api-platform-frontend/src/app/core/components/icon.component.ts>) · ICONS, IconComponent
- [language-picker.component.ts](<../saas-api-platform-frontend/src/app/core/components/language-picker.component.ts>) · LanguagePickerComponent
- [load-state.component.ts](<../saas-api-platform-frontend/src/app/core/components/load-state.component.ts>) · LoadStateComponent
- [org-switcher.component.spec.ts](<../saas-api-platform-frontend/src/app/core/components/org-switcher.component.spec.ts>) · 4 it/test
- [org-switcher.component.ts](<../saas-api-platform-frontend/src/app/core/components/org-switcher.component.ts>) · OrgSwitcherComponent
- [pagination.component.spec.ts](<../saas-api-platform-frontend/src/app/core/components/pagination.component.spec.ts>) · 2 it/test
- [pagination.component.ts](<../saas-api-platform-frontend/src/app/core/components/pagination.component.ts>) · PaginationComponent
- [toast-container.component.ts](<../saas-api-platform-frontend/src/app/core/components/toast-container.component.ts>) · ToastContainerComponent
- [traffic-chart.component.ts](<../saas-api-platform-frontend/src/app/core/components/traffic-chart.component.ts>) · TrafficChartComponent

### `saas-api-platform-frontend/src/app/core/directives`

- [card-table.directive.spec.ts](<../saas-api-platform-frontend/src/app/core/directives/card-table.directive.spec.ts>) · 1 it/test
- [card-table.directive.ts](<../saas-api-platform-frontend/src/app/core/directives/card-table.directive.ts>) · CardTableDirective
- [has-permission.directive.ts](<../saas-api-platform-frontend/src/app/core/directives/has-permission.directive.ts>) · HasPermissionDirective

### `saas-api-platform-frontend/src/app/core/guards`

- [auth.guard.spec.ts](<../saas-api-platform-frontend/src/app/core/guards/auth.guard.spec.ts>) · 6 it/test
- [auth.guard.ts](<../saas-api-platform-frontend/src/app/core/guards/auth.guard.ts>) · loginUrl, returnUrl, keepReturnUrl, takeReturnUrl, authGuard, adminGuard, permissionGuard, guestGuard

### `saas-api-platform-frontend/src/app/core/i18n`

- [en.json](<../saas-api-platform-frontend/src/app/core/i18n/en.json>)
- [ja.json](<../saas-api-platform-frontend/src/app/core/i18n/ja.json>)
- [ko.json](<../saas-api-platform-frontend/src/app/core/i18n/ko.json>)
- [vi.json](<../saas-api-platform-frontend/src/app/core/i18n/vi.json>)
- [zh.json](<../saas-api-platform-frontend/src/app/core/i18n/zh.json>)

### `saas-api-platform-frontend/src/app/core/interceptors`

- [correlation-id.interceptor.ts](<../saas-api-platform-frontend/src/app/core/interceptors/correlation-id.interceptor.ts>) · correlationIdInterceptor
- [jwt.interceptor.spec.ts](<../saas-api-platform-frontend/src/app/core/interceptors/jwt.interceptor.spec.ts>) · 7 it/test
- [jwt.interceptor.ts](<../saas-api-platform-frontend/src/app/core/interceptors/jwt.interceptor.ts>) · jwtInterceptor
- [language.interceptor.spec.ts](<../saas-api-platform-frontend/src/app/core/interceptors/language.interceptor.spec.ts>) · 1 it/test
- [language.interceptor.ts](<../saas-api-platform-frontend/src/app/core/interceptors/language.interceptor.ts>) · languageInterceptor

### `saas-api-platform-frontend/src/app/core/models`

- [audit-actions.ts](<../saas-api-platform-frontend/src/app/core/models/audit-actions.ts>) · AUDIT_ACTIONS
- [billing.ts](<../saas-api-platform-frontend/src/app/core/models/billing.ts>)
- [common.ts](<../saas-api-platform-frontend/src/app/core/models/common.ts>)
- [gateway.ts](<../saas-api-platform-frontend/src/app/core/models/gateway.ts>)
- [identity.ts](<../saas-api-platform-frontend/src/app/core/models/identity.ts>)
- [index.ts](<../saas-api-platform-frontend/src/app/core/models/index.ts>)
- [observability.ts](<../saas-api-platform-frontend/src/app/core/models/observability.ts>)
- [support.ts](<../saas-api-platform-frontend/src/app/core/models/support.ts>)
- [webhooks.ts](<../saas-api-platform-frontend/src/app/core/models/webhooks.ts>) · WEBHOOK_EVENTS

### `saas-api-platform-frontend/src/app/core/pipes`

- [localized-date.pipe.ts](<../saas-api-platform-frontend/src/app/core/pipes/localized-date.pipe.ts>) · LocalizedDatePipe
- [localized-number.pipe.spec.ts](<../saas-api-platform-frontend/src/app/core/pipes/localized-number.pipe.spec.ts>) · 2 it/test
- [localized-number.pipe.ts](<../saas-api-platform-frontend/src/app/core/pipes/localized-number.pipe.ts>) · localNumber, localMoney, LocalizedNumberPipe, MoneyPipe

### `saas-api-platform-frontend/src/app/core/services`

- [alert.service.ts](<../saas-api-platform-frontend/src/app/core/services/alert.service.ts>) · AlertService
- [analytics.service.ts](<../saas-api-platform-frontend/src/app/core/services/analytics.service.ts>) · AnalyticsService
- [audit.service.ts](<../saas-api-platform-frontend/src/app/core/services/audit.service.ts>) · AuditService
- [auth.service.spec.ts](<../saas-api-platform-frontend/src/app/core/services/auth.service.spec.ts>) · 14 it/test
- [auth.service.ts](<../saas-api-platform-frontend/src/app/core/services/auth.service.ts>) · AuthService
- [billing-engine.service.ts](<../saas-api-platform-frontend/src/app/core/services/billing-engine.service.ts>) · BillingEngineService
- [clipboard.service.ts](<../saas-api-platform-frontend/src/app/core/services/clipboard.service.ts>) · ClipboardService
- [confirm.service.ts](<../saas-api-platform-frontend/src/app/core/services/confirm.service.ts>) · ConfirmService
- [coupon.service.ts](<../saas-api-platform-frontend/src/app/core/services/coupon.service.ts>) · CouponService
- [endpoint-policy.service.ts](<../saas-api-platform-frontend/src/app/core/services/endpoint-policy.service.ts>) · EndpointPolicyService
- [firewall.service.ts](<../saas-api-platform-frontend/src/app/core/services/firewall.service.ts>) · FirewallService
- [invoice.service.ts](<../saas-api-platform-frontend/src/app/core/services/invoice.service.ts>) · InvoiceService
- [notification.service.ts](<../saas-api-platform-frontend/src/app/core/services/notification.service.ts>) · NotificationService
- [organization-admin.service.ts](<../saas-api-platform-frontend/src/app/core/services/organization-admin.service.ts>) · OrganizationAdminService
- [page-title.strategy.ts](<../saas-api-platform-frontend/src/app/core/services/page-title.strategy.ts>) · PageTitleStrategy
- [product.service.ts](<../saas-api-platform-frontend/src/app/core/services/product.service.ts>) · ProductService
- [realtime-socket.service.spec.ts](<../saas-api-platform-frontend/src/app/core/services/realtime-socket.service.spec.ts>) · 4 it/test
- [realtime-socket.service.ts](<../saas-api-platform-frontend/src/app/core/services/realtime-socket.service.ts>) · RealtimeSocketService
- [report.service.ts](<../saas-api-platform-frontend/src/app/core/services/report.service.ts>) · ReportService
- [status.service.ts](<../saas-api-platform-frontend/src/app/core/services/status.service.ts>) · StatusService
- [subscription.service.ts](<../saas-api-platform-frontend/src/app/core/services/subscription.service.ts>) · SubscriptionService
- [support-ticket.service.ts](<../saas-api-platform-frontend/src/app/core/services/support-ticket.service.ts>) · SupportTicketService
- [team.service.ts](<../saas-api-platform-frontend/src/app/core/services/team.service.ts>) · TeamService
- [toast.service.spec.ts](<../saas-api-platform-frontend/src/app/core/services/toast.service.spec.ts>) · 3 it/test
- [toast.service.ts](<../saas-api-platform-frontend/src/app/core/services/toast.service.ts>) · ToastService
- [tracing.service.ts](<../saas-api-platform-frontend/src/app/core/services/tracing.service.ts>) · TRACES_AT_A_TIME, TracingService
- [translation.service.spec.ts](<../saas-api-platform-frontend/src/app/core/services/translation.service.spec.ts>) · 9 it/test
- [translation.service.ts](<../saas-api-platform-frontend/src/app/core/services/translation.service.ts>) · LANGUAGES, linkedLanguage, initialLanguage, TranslationService
- [user.service.ts](<../saas-api-platform-frontend/src/app/core/services/user.service.ts>) · UserService
- [webhook.service.ts](<../saas-api-platform-frontend/src/app/core/services/webhook.service.ts>) · WebhookService

### `saas-api-platform-frontend/src/app/core/utils`

- [action.ts](<../saas-api-platform-frontend/src/app/core/utils/action.ts>) · Action
- [loader.spec.ts](<../saas-api-platform-frontend/src/app/core/utils/loader.spec.ts>) · 6 it/test
- [loader.ts](<../saas-api-platform-frontend/src/app/core/utils/loader.ts>) · Loader, loader
- [problem.spec.ts](<../saas-api-platform-frontend/src/app/core/utils/problem.spec.ts>) · 3 it/test
- [problem.ts](<../saas-api-platform-frontend/src/app/core/utils/problem.ts>) · problemText, problemCode
- [reenter.ts](<../saas-api-platform-frontend/src/app/core/utils/reenter.ts>) · SWITCHING_ORGANIZATION_URL, reenter
- [save-file.ts](<../saas-api-platform-frontend/src/app/core/utils/save-file.ts>) · saveFile
- [stale-page.spec.ts](<../saas-api-platform-frontend/src/app/core/utils/stale-page.spec.ts>) · 2 it/test
- [stale-page.ts](<../saas-api-platform-frontend/src/app/core/utils/stale-page.ts>) · reloadStalePage
- [tier-label.ts](<../saas-api-platform-frontend/src/app/core/utils/tier-label.ts>) · tierLabel

### `saas-api-platform-frontend/src/app/features`

- [page-states.spec.ts](<../saas-api-platform-frontend/src/app/features/page-states.spec.ts>) · 10 it/test

### `saas-api-platform-frontend/src/app/features/admin/admin-dashboard`

- [admin-dashboard.component.ts](<../saas-api-platform-frontend/src/app/features/admin/admin-dashboard/admin-dashboard.component.ts>) · AdminDashboardComponent

### `saas-api-platform-frontend/src/app/features/admin/audit-logs`

- [audit-logs.component.ts](<../saas-api-platform-frontend/src/app/features/admin/audit-logs/audit-logs.component.ts>) · AuditLogsComponent

### `saas-api-platform-frontend/src/app/features/admin/coupons`

- [coupons.component.spec.ts](<../saas-api-platform-frontend/src/app/features/admin/coupons/coupons.component.spec.ts>) · 3 it/test
- [coupons.component.ts](<../saas-api-platform-frontend/src/app/features/admin/coupons/coupons.component.ts>) · AdminCouponsComponent

### `saas-api-platform-frontend/src/app/features/admin/customer-billing`

- [customer-billing.component.spec.ts](<../saas-api-platform-frontend/src/app/features/admin/customer-billing/customer-billing.component.spec.ts>) · 7 it/test
- [customer-billing.component.ts](<../saas-api-platform-frontend/src/app/features/admin/customer-billing/customer-billing.component.ts>) · AdminCustomerBillingComponent
- [payments.component.ts](<../saas-api-platform-frontend/src/app/features/admin/customer-billing/payments.component.ts>) · AdminPaymentsComponent

### `saas-api-platform-frontend/src/app/features/admin/firewall`

- [firewall.component.spec.ts](<../saas-api-platform-frontend/src/app/features/admin/firewall/firewall.component.spec.ts>) · 3 it/test
- [firewall.component.ts](<../saas-api-platform-frontend/src/app/features/admin/firewall/firewall.component.ts>) · FirewallComponent

### `saas-api-platform-frontend/src/app/features/admin/organizations`

- [organizations.component.spec.ts](<../saas-api-platform-frontend/src/app/features/admin/organizations/organizations.component.spec.ts>) · 3 it/test
- [organizations.component.ts](<../saas-api-platform-frontend/src/app/features/admin/organizations/organizations.component.ts>) · AdminOrganizationsComponent

### `saas-api-platform-frontend/src/app/features/admin/products`

- [products.component.spec.ts](<../saas-api-platform-frontend/src/app/features/admin/products/products.component.spec.ts>) · 3 it/test
- [products.component.ts](<../saas-api-platform-frontend/src/app/features/admin/products/products.component.ts>) · AdminProductsComponent

### `saas-api-platform-frontend/src/app/features/admin/users`

- [users.component.spec.ts](<../saas-api-platform-frontend/src/app/features/admin/users/users.component.spec.ts>) · 4 it/test
- [users.component.ts](<../saas-api-platform-frontend/src/app/features/admin/users/users.component.ts>) · AdminUsersComponent

### `saas-api-platform-frontend/src/app/features/auth`

- [access-icon.component.ts](<../saas-api-platform-frontend/src/app/features/auth/access-icon.component.ts>) · AccessIconComponent
- [email-actions.component.spec.ts](<../saas-api-platform-frontend/src/app/features/auth/email-actions.component.spec.ts>) · 3 it/test
- [email-actions.component.ts](<../saas-api-platform-frontend/src/app/features/auth/email-actions.component.ts>) · EmailActionsComponent
- [oauth-buttons.component.spec.ts](<../saas-api-platform-frontend/src/app/features/auth/oauth-buttons.component.spec.ts>) · 3 it/test
- [oauth-buttons.component.ts](<../saas-api-platform-frontend/src/app/features/auth/oauth-buttons.component.ts>) · OAuthButtonsComponent
- [recovery.component.html](<../saas-api-platform-frontend/src/app/features/auth/recovery.component.html>)
- [recovery.component.ts](<../saas-api-platform-frontend/src/app/features/auth/recovery.component.ts>) · RecoveryComponent

### `saas-api-platform-frontend/src/app/features/auth/login`

- [login.component.html](<../saas-api-platform-frontend/src/app/features/auth/login/login.component.html>)
- [login.component.spec.ts](<../saas-api-platform-frontend/src/app/features/auth/login/login.component.spec.ts>) · 7 it/test
- [login.component.ts](<../saas-api-platform-frontend/src/app/features/auth/login/login.component.ts>) · LoginComponent

### `saas-api-platform-frontend/src/app/features/auth/register`

- [register.component.html](<../saas-api-platform-frontend/src/app/features/auth/register/register.component.html>)
- [register.component.ts](<../saas-api-platform-frontend/src/app/features/auth/register/register.component.ts>) · RegisterComponent

### `saas-api-platform-frontend/src/app/features/billing`

- [invoice-badge.ts](<../saas-api-platform-frontend/src/app/features/billing/invoice-badge.ts>) · invoiceBadge
- [invoice-lines.component.ts](<../saas-api-platform-frontend/src/app/features/billing/invoice-lines.component.ts>) · InvoiceLinesComponent

### `saas-api-platform-frontend/src/app/features/billing/billing-calculator`

- [billing-calculator.component.spec.ts](<../saas-api-platform-frontend/src/app/features/billing/billing-calculator/billing-calculator.component.spec.ts>) · 3 it/test
- [billing-calculator.component.ts](<../saas-api-platform-frontend/src/app/features/billing/billing-calculator/billing-calculator.component.ts>) · BillingCalculatorComponent

### `saas-api-platform-frontend/src/app/features/billing/invoices`

- [invoices.component.spec.ts](<../saas-api-platform-frontend/src/app/features/billing/invoices/invoices.component.spec.ts>) · 5 it/test
- [invoices.component.ts](<../saas-api-platform-frontend/src/app/features/billing/invoices/invoices.component.ts>) · InvoicesComponent
- [this-month.component.ts](<../saas-api-platform-frontend/src/app/features/billing/invoices/this-month.component.ts>) · ThisMonthComponent

### `saas-api-platform-frontend/src/app/features/billing/marketplace`

- [marketplace.component.spec.ts](<../saas-api-platform-frontend/src/app/features/billing/marketplace/marketplace.component.spec.ts>) · 10 it/test
- [marketplace.component.ts](<../saas-api-platform-frontend/src/app/features/billing/marketplace/marketplace.component.ts>) · MarketplaceComponent

### `saas-api-platform-frontend/src/app/features/gateway`

- [api-keys.page.spec.ts](<../saas-api-platform-frontend/src/app/features/gateway/api-keys.page.spec.ts>) · 6 it/test
- [api-keys.page.ts](<../saas-api-platform-frontend/src/app/features/gateway/api-keys.page.ts>) · ApiKeysPage
- [endpoint-policies.page.ts](<../saas-api-platform-frontend/src/app/features/gateway/endpoint-policies.page.ts>) · EndpointPoliciesPage
- [gateway-api.service.ts](<../saas-api-platform-frontend/src/app/features/gateway/gateway-api.service.ts>) · GatewayApiService
- [gateway.models.ts](<../saas-api-platform-frontend/src/app/features/gateway/gateway.models.ts>)
- [playground.page.spec.ts](<../saas-api-platform-frontend/src/app/features/gateway/playground.page.spec.ts>) · 5 it/test
- [playground.page.ts](<../saas-api-platform-frontend/src/app/features/gateway/playground.page.ts>) · PlaygroundPage
- [upstream-apis.page.ts](<../saas-api-platform-frontend/src/app/features/gateway/upstream-apis.page.ts>) · UpstreamApisPage

### `saas-api-platform-frontend/src/app/features/identity/profile`

- [profile.component.spec.ts](<../saas-api-platform-frontend/src/app/features/identity/profile/profile.component.spec.ts>) · 3 it/test
- [profile.component.ts](<../saas-api-platform-frontend/src/app/features/identity/profile/profile.component.ts>) · ProfileComponent

### `saas-api-platform-frontend/src/app/features/identity/teams`

- [teams.component.spec.ts](<../saas-api-platform-frontend/src/app/features/identity/teams/teams.component.spec.ts>) · 5 it/test
- [teams.component.ts](<../saas-api-platform-frontend/src/app/features/identity/teams/teams.component.ts>) · TeamsComponent

### `saas-api-platform-frontend/src/app/features/observability`

- [live-logs.page.ts](<../saas-api-platform-frontend/src/app/features/observability/live-logs.page.ts>) · LiveLogsComponent

### `saas-api-platform-frontend/src/app/features/observability/alerts`

- [alerts.component.ts](<../saas-api-platform-frontend/src/app/features/observability/alerts/alerts.component.ts>) · AlertsComponent

### `saas-api-platform-frontend/src/app/features/observability/dashboard`

- [dashboard-billing.component.ts](<../saas-api-platform-frontend/src/app/features/observability/dashboard/dashboard-billing.component.ts>) · DashboardBillingComponent
- [dashboard.component.ts](<../saas-api-platform-frontend/src/app/features/observability/dashboard/dashboard.component.ts>) · DeveloperDashboardComponent

### `saas-api-platform-frontend/src/app/features/observability/tracing`

- [tracing.component.spec.ts](<../saas-api-platform-frontend/src/app/features/observability/tracing/tracing.component.spec.ts>) · 2 it/test
- [tracing.component.ts](<../saas-api-platform-frontend/src/app/features/observability/tracing/tracing.component.ts>) · TracingComponent

### `saas-api-platform-frontend/src/app/features/public`

- [not-found.component.ts](<../saas-api-platform-frontend/src/app/features/public/not-found.component.ts>) · NotFoundComponent

### `saas-api-platform-frontend/src/app/features/public/status`

- [status.component.spec.ts](<../saas-api-platform-frontend/src/app/features/public/status/status.component.spec.ts>) · 4 it/test
- [status.component.ts](<../saas-api-platform-frontend/src/app/features/public/status/status.component.ts>) · PublicStatusComponent

### `saas-api-platform-frontend/src/app/features/support/tickets`

- [support-tickets.component.spec.ts](<../saas-api-platform-frontend/src/app/features/support/tickets/support-tickets.component.spec.ts>) · 8 it/test
- [support-tickets.component.ts](<../saas-api-platform-frontend/src/app/features/support/tickets/support-tickets.component.ts>) · SupportTicketsComponent

### `saas-api-platform-frontend/src/app/features/webhooks/endpoints`

- [webhook-deliveries.component.ts](<../saas-api-platform-frontend/src/app/features/webhooks/endpoints/webhook-deliveries.component.ts>) · WebhookDeliveriesComponent
- [webhook-form.component.ts](<../saas-api-platform-frontend/src/app/features/webhooks/endpoints/webhook-form.component.ts>) · WebhookFormComponent
- [webhook-secret-dialog.component.ts](<../saas-api-platform-frontend/src/app/features/webhooks/endpoints/webhook-secret-dialog.component.ts>) · WebhookSecretDialogComponent
- [webhooks.component.spec.ts](<../saas-api-platform-frontend/src/app/features/webhooks/endpoints/webhooks.component.spec.ts>) · 7 it/test
- [webhooks.component.ts](<../saas-api-platform-frontend/src/app/features/webhooks/endpoints/webhooks.component.ts>) · WebhooksComponent

### `saas-api-platform-frontend/src/app/layouts/auth-layout`

- [auth-layout.component.ts](<../saas-api-platform-frontend/src/app/layouts/auth-layout/auth-layout.component.ts>) · AuthLayoutComponent

### `saas-api-platform-frontend/src/app/layouts/main-layout`

- [app-header.component.ts](<../saas-api-platform-frontend/src/app/layouts/main-layout/app-header.component.ts>) · AppHeaderComponent
- [gateway-status.ts](<../saas-api-platform-frontend/src/app/layouts/main-layout/gateway-status.ts>) · STATUS_BADGES
- [main-layout.component.spec.ts](<../saas-api-platform-frontend/src/app/layouts/main-layout/main-layout.component.spec.ts>) · 7 it/test
- [main-layout.component.ts](<../saas-api-platform-frontend/src/app/layouts/main-layout/main-layout.component.ts>) · MainLayoutComponent
- [nav-items.ts](<../saas-api-platform-frontend/src/app/layouts/main-layout/nav-items.ts>) · NAV_SECTIONS, NAV_FOOTER
- [notification-bell.component.spec.ts](<../saas-api-platform-frontend/src/app/layouts/main-layout/notification-bell.component.spec.ts>) · 5 it/test
- [notification-bell.component.ts](<../saas-api-platform-frontend/src/app/layouts/main-layout/notification-bell.component.ts>) · NotificationBellComponent
- [sidebar.component.spec.ts](<../saas-api-platform-frontend/src/app/layouts/main-layout/sidebar.component.spec.ts>) · 7 it/test
- [sidebar.component.ts](<../saas-api-platform-frontend/src/app/layouts/main-layout/sidebar.component.ts>) · SidebarComponent
- [user-menu.component.spec.ts](<../saas-api-platform-frontend/src/app/layouts/main-layout/user-menu.component.spec.ts>) · 4 it/test
- [user-menu.component.ts](<../saas-api-platform-frontend/src/app/layouts/main-layout/user-menu.component.ts>) · UserMenuComponent

### `saas-api-platform-frontend/src/environments`

- [demo-account.ts](<../saas-api-platform-frontend/src/environments/demo-account.ts>)
- [environment.production.ts](<../saas-api-platform-frontend/src/environments/environment.production.ts>) · environment
- [environment.ts](<../saas-api-platform-frontend/src/environments/environment.ts>) · environment

### `saas-api-platform-portal`

- [.dockerignore](<../saas-api-platform-portal/.dockerignore>)
- [.env.example](<../saas-api-platform-portal/.env.example>)
- [.gitignore](<../saas-api-platform-portal/.gitignore>)
- [.lintstagedrc.json](<../saas-api-platform-portal/.lintstagedrc.json>)
- [.prettierignore](<../saas-api-platform-portal/.prettierignore>)
- [.prettierrc](<../saas-api-platform-portal/.prettierrc>)
- [AGENTS.md](<../saas-api-platform-portal/AGENTS.md>)
- [Dockerfile](<../saas-api-platform-portal/Dockerfile>)
- [README.md](<../saas-api-platform-portal/README.md>)
- [eslint.config.mjs](<../saas-api-platform-portal/eslint.config.mjs>)
- [next.config.ts](<../saas-api-platform-portal/next.config.ts>)
- [package.json](<../saas-api-platform-portal/package.json>)
- [tsconfig.json](<../saas-api-platform-portal/tsconfig.json>)
- [vitest.config.mts](<../saas-api-platform-portal/vitest.config.mts>)

### `saas-api-platform-portal/src`

- [proxy.test.ts](<../saas-api-platform-portal/src/proxy.test.ts>) · 4 it/test
- [proxy.ts](<../saas-api-platform-portal/src/proxy.ts>) · proxy, config
- [raw.d.ts](<../saas-api-platform-portal/src/raw.d.ts>)

### `saas-api-platform-portal/src/app`

- [globals.css](<../saas-api-platform-portal/src/app/globals.css>)
- [robots.ts](<../saas-api-platform-portal/src/app/robots.ts>) · robots
- [sitemap.ts](<../saas-api-platform-portal/src/app/sitemap.ts>) · sitemap

### `saas-api-platform-portal/src/app/[lang]`

- [error.test.tsx](<../saas-api-platform-portal/src/app/[lang]/error.test.tsx>) · 2 it/test
- [error.tsx](<../saas-api-platform-portal/src/app/[lang]/error.tsx>) · ErrorPage
- [layout.tsx](<../saas-api-platform-portal/src/app/[lang]/layout.tsx>) · generateStaticParams, generateMetadata, viewport, RootLayout
- [not-found.tsx](<../saas-api-platform-portal/src/app/[lang]/not-found.tsx>) · generateMetadata, NotFound
- [opengraph-image.tsx](<../saas-api-platform-portal/src/app/[lang]/opengraph-image.tsx>) · alt, size, contentType, generateStaticParams, OpenGraphImage
- [page.tsx](<../saas-api-platform-portal/src/app/[lang]/page.tsx>) · generateMetadata, HomePage

### `saas-api-platform-portal/src/app/[lang]/[...rest]`

- [page.tsx](<../saas-api-platform-portal/src/app/[lang]/[...rest]/page.tsx>) · UnknownPage

### `saas-api-platform-portal/src/app/[lang]/docs`

- [layout.tsx](<../saas-api-platform-portal/src/app/[lang]/docs/layout.tsx>) · DocsLayout
- [page.tsx](<../saas-api-platform-portal/src/app/[lang]/docs/page.tsx>) · generateMetadata, DocsIndexPage

### `saas-api-platform-portal/src/app/[lang]/docs/[slug]`

- [page.tsx](<../saas-api-platform-portal/src/app/[lang]/docs/[slug]/page.tsx>) · generateStaticParams, generateMetadata, DocPage

### `saas-api-platform-portal/src/app/[lang]/pricing`

- [actions.ts](<../saas-api-platform-portal/src/app/[lang]/pricing/actions.ts>) · estimateQuote
- [coupon-hint.test.tsx](<../saas-api-platform-portal/src/app/[lang]/pricing/coupon-hint.test.tsx>) · 2 it/test
- [coupon-hint.tsx](<../saas-api-platform-portal/src/app/[lang]/pricing/coupon-hint.tsx>) · CouponHint
- [page.tsx](<../saas-api-platform-portal/src/app/[lang]/pricing/page.tsx>) · generateMetadata, PricingPage
- [quote-estimator.test.tsx](<../saas-api-platform-portal/src/app/[lang]/pricing/quote-estimator.test.tsx>) · 8 it/test
- [quote-estimator.tsx](<../saas-api-platform-portal/src/app/[lang]/pricing/quote-estimator.tsx>) · QuoteEstimator
- [quote-form.test.ts](<../saas-api-platform-portal/src/app/[lang]/pricing/quote-form.test.ts>) · 6 it/test
- [quote-form.ts](<../saas-api-platform-portal/src/app/[lang]/pricing/quote-form.ts>) · PLAN_TYPES, quoteFormSchema, formValues, initialQuoteState

### `saas-api-platform-portal/src/app/[lang]/privacy`

- [page.tsx](<../saas-api-platform-portal/src/app/[lang]/privacy/page.tsx>) · generateMetadata, PrivacyPage

### `saas-api-platform-portal/src/app/[lang]/status`

- [page.tsx](<../saas-api-platform-portal/src/app/[lang]/status/page.tsx>) · generateMetadata, StatusPage

### `saas-api-platform-portal/src/app/[lang]/terms`

- [page.tsx](<../saas-api-platform-portal/src/app/[lang]/terms/page.tsx>) · generateMetadata, TermsPage

### `saas-api-platform-portal/src/components`

- [auto-refresh.test.tsx](<../saas-api-platform-portal/src/components/auto-refresh.test.tsx>) · 2 it/test
- [auto-refresh.tsx](<../saas-api-platform-portal/src/components/auto-refresh.tsx>) · AutoRefresh
- [code-block.tsx](<../saas-api-platform-portal/src/components/code-block.tsx>) · CodeBlock
- [language-menu.test.tsx](<../saas-api-platform-portal/src/components/language-menu.test.tsx>) · 2 it/test
- [language-menu.tsx](<../saas-api-platform-portal/src/components/language-menu.tsx>) · LanguageMenu
- [legal-page.test.tsx](<../saas-api-platform-portal/src/components/legal-page.test.tsx>) · 6 it/test
- [legal-page.tsx](<../saas-api-platform-portal/src/components/legal-page.tsx>) · LegalPage
- [nav-link.tsx](<../saas-api-platform-portal/src/components/nav-link.tsx>) · NavLink
- [request-flow.tsx](<../saas-api-platform-portal/src/components/request-flow.tsx>) · PIPELINE_ERRORS, RequestFlow
- [site-footer.test.tsx](<../saas-api-platform-portal/src/components/site-footer.test.tsx>) · 3 it/test
- [site-footer.tsx](<../saas-api-platform-portal/src/components/site-footer.tsx>) · SiteFooter
- [site-header.tsx](<../saas-api-platform-portal/src/components/site-header.tsx>) · SiteHeader
- [status-board.test.tsx](<../saas-api-platform-portal/src/components/status-board.test.tsx>) · 5 it/test
- [status-board.tsx](<../saas-api-platform-portal/src/components/status-board.tsx>) · StatusOutage, StatusBoard

### `saas-api-platform-portal/src/content/docs`

- [index.ts](<../saas-api-platform-portal/src/content/docs/index.ts>) · DOC_SLUGS, docsFor, findDoc

### `saas-api-platform-portal/src/content/docs/bodies`

- [bodies.test.tsx](<../saas-api-platform-portal/src/content/docs/bodies/bodies.test.tsx>) · 6 it/test
- [en.tsx](<../saas-api-platform-portal/src/content/docs/bodies/en.tsx>) · en
- [index.ts](<../saas-api-platform-portal/src/content/docs/bodies/index.ts>) · DOC_BODIES
- [ja.tsx](<../saas-api-platform-portal/src/content/docs/bodies/ja.tsx>) · ja
- [ko.tsx](<../saas-api-platform-portal/src/content/docs/bodies/ko.tsx>) · ko
- [vi.tsx](<../saas-api-platform-portal/src/content/docs/bodies/vi.tsx>) · vi
- [zh.tsx](<../saas-api-platform-portal/src/content/docs/bodies/zh.tsx>) · zh

### `saas-api-platform-portal/src/content/docs/samples`

- [call-gateway.mjs](<../saas-api-platform-portal/src/content/docs/samples/call-gateway.mjs>) · callGateway
- [index.ts](<../saas-api-platform-portal/src/content/docs/samples/index.ts>) · CALL_GATEWAY_SAMPLE, VERIFY_WEBHOOK_SAMPLE, WEBHOOK_REQUEST_SAMPLE, problemSample
- [samples.test.ts](<../saas-api-platform-portal/src/content/docs/samples/samples.test.ts>) · 10 it/test
- [verify-webhook.mjs](<../saas-api-platform-portal/src/content/docs/samples/verify-webhook.mjs>) · verifyWebhook

### `saas-api-platform-portal/src/content/legal`

- [index.ts](<../saas-api-platform-portal/src/content/legal/index.ts>) · LEGAL_SLUGS, LEGAL_UPDATED, LEGAL_META, legalMetadata

### `saas-api-platform-portal/src/content/legal/bodies`

- [en.tsx](<../saas-api-platform-portal/src/content/legal/bodies/en.tsx>) · en
- [index.ts](<../saas-api-platform-portal/src/content/legal/bodies/index.ts>) · LEGAL_BODIES
- [ja.tsx](<../saas-api-platform-portal/src/content/legal/bodies/ja.tsx>) · ja
- [ko.tsx](<../saas-api-platform-portal/src/content/legal/bodies/ko.tsx>) · ko
- [vi.tsx](<../saas-api-platform-portal/src/content/legal/bodies/vi.tsx>) · vi
- [zh.tsx](<../saas-api-platform-portal/src/content/legal/bodies/zh.tsx>) · zh

### `saas-api-platform-portal/src/i18n`

- [dictionaries.test.ts](<../saas-api-platform-portal/src/i18n/dictionaries.test.ts>) · 5 it/test
- [format-message.ts](<../saas-api-platform-portal/src/i18n/format-message.ts>) · format
- [get-dictionary.ts](<../saas-api-platform-portal/src/i18n/get-dictionary.ts>) · getDictionary
- [locales.test.ts](<../saas-api-platform-portal/src/i18n/locales.test.ts>) · 5 it/test
- [locales.ts](<../saas-api-platform-portal/src/i18n/locales.ts>) · LOCALES, DEFAULT_LOCALE, LOCALE_NAMES, LOCALE_TAGS, HREFLANG, OG_LOCALES, LOCALE_COOKIE, hasLocale, negotiateLocale, localePath
- [metadata.test.ts](<../saas-api-platform-portal/src/i18n/metadata.test.ts>) · 3 it/test
- [metadata.ts](<../saas-api-platform-portal/src/i18n/metadata.ts>) · languageLinks, alternates

### `saas-api-platform-portal/src/i18n/dictionaries`

- [en.json](<../saas-api-platform-portal/src/i18n/dictionaries/en.json>)
- [ja.json](<../saas-api-platform-portal/src/i18n/dictionaries/ja.json>)
- [ko.json](<../saas-api-platform-portal/src/i18n/dictionaries/ko.json>)
- [vi.json](<../saas-api-platform-portal/src/i18n/dictionaries/vi.json>)
- [zh.json](<../saas-api-platform-portal/src/i18n/dictionaries/zh.json>)

### `saas-api-platform-portal/src/lib`

- [config.test.ts](<../saas-api-platform-portal/src/lib/config.test.ts>) · 3 it/test
- [config.ts](<../saas-api-platform-portal/src/lib/config.ts>) · config, consoleLink
- [format.ts](<../saas-api-platform-portal/src/lib/format.ts>) · formatUsd, formatUnitUsd, formatVnd, formatCount, formatDuration

### `saas-api-platform-portal/src/lib/api`

- [client.ts](<../saas-api-platform-portal/src/lib/api/client.ts>) · api, problemMessage
- [public.test.ts](<../saas-api-platform-portal/src/lib/api/public.test.ts>) · 6 it/test
- [public.ts](<../saas-api-platform-portal/src/lib/api/public.ts>) · getProducts, STATUS_REVALIDATE_SECONDS, getPublicStatus
- [schema.d.ts](<../saas-api-platform-portal/src/lib/api/schema.d.ts>)

### `saas-api-platform-portal/test`

- [server-only-stub.ts](<../saas-api-platform-portal/test/server-only-stub.ts>)

### `services/sample-upstream`

- [.dockerignore](<../services/sample-upstream/.dockerignore>)
- [Dockerfile](<../services/sample-upstream/Dockerfile>)
- [package.json](<../services/sample-upstream/package.json>)
- [tsconfig.json](<../services/sample-upstream/tsconfig.json>)

### `services/sample-upstream/src`

- [app.spec.ts](<../services/sample-upstream/src/app.spec.ts>) · 14 it/test
- [app.ts](<../services/sample-upstream/src/app.ts>) · createApp
- [server.ts](<../services/sample-upstream/src/server.ts>)
