# Bản đồ mã nguồn tại ce98df0

Phụ lục của [prompt phát triển](AI_PROJECT_PROMPT.md). Tạo bằng phân tích tĩnh từ Git và OpenAPI. Khi mã thay đổi, đối chiếu lại với nhánh hiện tại.

## Phần bổ sung sau mốc ce98df0

Đọc [tiến độ](PRODUCTION_READINESS.md) và [cách chạy thử](PILOT_RUNBOOK.md) trước. Danh sách bên dưới là ảnh chụp tại commit gốc. Phần bổ sung chính ở bản đang phát triển gồm các thay đổi sau.

- [Khởi tạo quản trị](../saas-api-platform-backend/src/operations/admin-access.ts), [quyền runtime](../deploy/runtime-grants.sql), [kiểm thử phân quyền giữa tổ chức](../saas-api-platform-backend/test/isolation.e2e-spec.ts) và [che dữ liệu](../saas-api-platform-backend/src/modules/gateway/domain/mask-response.ts).
- [Thử lỗi Redis và PostgreSQL](../deploy/fault-drill.cjs), [kiểm tra cấu hình Compose và quyền tài khoản](../deploy/check-production.mjs), [kiểm tra bản phát hành](../deploy/release.mjs) và [đối soát kỳ chỉ đọc](../saas-api-platform-backend/src/operations/review-period.ts).
- [Migration pilot](../saas-api-platform-backend/prisma/migrations/20261220000000_pilot/migration.sql) thêm EmailAction, UsageEvent, WebhookOutbox cùng trường phiên, xác minh, kỳ và chi tiết hóa đơn.
- [Migration email](../saas-api-platform-backend/prisma/migrations/20261221000000_mail_delivery/migration.sql) thêm trạng thái gửi và thử lại cho [worker Gmail](../saas-api-platform-backend/src/modules/identity/infrastructure/gmail-delivery.ts). Xem [xác thực TOTP](../saas-api-platform-backend/src/shared/auth/admin-mfa.ts), [khôi phục mật khẩu](../saas-api-platform-frontend/src/app/features/auth/recovery.component.ts), [kiểm thử trình duyệt](../e2e/tests/recovery.spec.ts) và [cấu hình, vận hành](EMAIL_AND_ACCESS.md).
- [Migration hủy gói và mã giảm giá](../saas-api-platform-backend/prisma/migrations/20261222000000_subscription_cancellation_and_coupon/migration.sql) thêm `cancelledAt` và điều khoản coupon vào Subscription. Xem [mua và hủy gói](../saas-api-platform-backend/src/modules/billing/application/catalog.service.ts) và [kiểm thử trình duyệt](../e2e/tests/plans-and-organizations.spec.ts).
- [Kết nối PostgreSQL bằng UTC](../saas-api-platform-backend/src/shared/prisma/pg-adapter.ts), [việc nền phải xong trước khi tắt](../saas-api-platform-backend/src/shared/background/background-tasks.service.ts) và [thứ tự tắt](../saas-api-platform-backend/src/shared/shared.module.ts).
- [Dọn nhật ký cũ](../saas-api-platform-backend/src/modules/observability/application/log-retention.service.ts), [kiểm tra lỗ hổng thư viện](../deploy/check-dependencies.mjs) và [cập nhật thư viện định kỳ](../.github/dependabot.yml).
- [Migration ngôn ngữ và email thông báo](../saas-api-platform-backend/prisma/migrations/20261222100000_account_language_and_notification_email/migration.sql) thêm `users.locale` và trạng thái gửi thư của thông báo. Xem [worker gửi thông báo](../saas-api-platform-backend/src/modules/identity/infrastructure/notification-mailer.ts) và [loại thông báo được gửi thư](../saas-api-platform-backend/src/shared/i18n/notifications.ts).
- Quản trị: [khóa tài khoản và tìm kiếm](../saas-api-platform-frontend/src/app/features/admin/users/users.component.ts), [gói và hóa đơn của khách hàng](../saas-api-platform-frontend/src/app/features/admin/customer-billing/customer-billing.component.ts), [kiểm thử trình duyệt](../e2e/tests/administration.spec.ts). Route mới: PATCH `users/{id}/status`.
- Giao diện dùng chung của console: [trạng thái tải](../saas-api-platform-frontend/src/app/core/utils/loader.ts) với [khung hiển thị](../saas-api-platform-frontend/src/app/core/components/load-state.component.ts), [chống gửi hai lần](../saas-api-platform-frontend/src/app/core/utils/action.ts), [hộp thoại](../saas-api-platform-frontend/src/app/core/components/dialog.component.ts), [câu hỏi xác nhận](../saas-api-platform-frontend/src/app/core/services/confirm.service.ts), [bảng thành thẻ trên điện thoại](../saas-api-platform-frontend/src/app/core/directives/card-table.directive.ts) và [kết nối trực tiếp](../saas-api-platform-frontend/src/app/core/services/realtime-socket.service.ts). Trang mới có dữ liệu phải thêm vào [bài kiểm thử chung](../saas-api-platform-frontend/src/app/features/page-states.spec.ts). Xem [kiểm thử trình duyệt](../e2e/tests/reliability.spec.ts).
- [Mã hành động của audit](../saas-api-platform-backend/src/shared/audit/audit-actions.ts): thêm mã mới thì thêm vào [bộ lọc](../saas-api-platform-frontend/src/app/core/models/audit-actions.ts) và năm từ điển, thiếu thì build hoặc test sẽ báo.
- [Hợp đồng hiện tại](../contracts/openapi.json) có 85 đường dẫn và 100 thao tác. Các route mới dưới `/api/v1` gồm GET `live`, POST `auth/{request-verification,verify-email,forgot-password,reset-password,accept-invitation}`, GET `invoices/usage/daily`, GET `payments/sandbox`, GET `webhooks/{id}/failed` và POST `webhooks/{id}/replay/{eventId}`.
- Xem [xác minh và lời mời](../saas-api-platform-backend/src/modules/identity/application/email-actions.service.ts), [ghi nhận sử dụng](../saas-api-platform-backend/src/modules/gateway/application/usage-recorder.service.ts), [outbox](../saas-api-platform-backend/src/modules/webhooks/application/webhooks.service.ts) và [giao diện email](../saas-api-platform-frontend/src/app/features/auth/email-actions.component.ts).

## API quản trị và API công khai

3.0.0 · 74 đường dẫn · 89 thao tác · 42 schema trong components. Có 68 thao tác không khai báo schema trực tiếp trong content của phản hồi 2xx. Có thể bao gồm phản hồi rỗng hoặc tệp. Dấu — không chứng minh endpoint thiếu dữ liệu. Xem controller để kiểm tra quyền và kiểu thực tế. Gateway /gw nằm ngoài danh sách này.

| HTTP | Đường dẫn | operationId | 2xx | Có schema 2xx |
|---|---|---|---|---|
| POST | `/api/v1/auth/register` | AuthController_register | 201 | Có |
| POST | `/api/v1/auth/login` | AuthController_login | 200 | Có |
| POST | `/api/v1/auth/refresh-token` | AuthController_refresh | 200 | Có |
| POST | `/api/v1/auth/switch-organization` | AuthController_switchOrganization | 200 | Có |
| GET | `/api/v1/auth/me` | AuthController_me | 200 | — |
| POST | `/api/v1/auth/logout` | AuthController_logout | 200 | — |
| GET | `/api/v1/users/me` | UsersController_me | 200 | — |
| PUT | `/api/v1/users/me` | UsersController_updateMe | 200 | — |
| POST | `/api/v1/users/change-password` | UsersController_changePassword | 200 | — |
| GET | `/api/v1/users` | UsersController_list | 200 | — |
| GET | `/api/v1/organizations` | OrganizationsController_mine | 200 | — |
| POST | `/api/v1/organizations` | OrganizationsController_create | 201 | — |
| GET | `/api/v1/teams` | TeamsController_current | 200 | — |
| POST | `/api/v1/teams/invite` | TeamsController_invite | 201 | — |
| PATCH | `/api/v1/teams/members/{memberId}/role` | TeamsController_updateRole | 200 | — |
| DELETE | `/api/v1/teams/members/{memberId}` | TeamsController_remove | 200 | — |
| GET | `/api/v1/upstream-apis` | UpstreamApisController_list | 200 | — |
| POST | `/api/v1/upstream-apis` | UpstreamApisController_create | 201 | — |
| GET | `/api/v1/upstream-apis/{id}` | UpstreamApisController_get | 200 | — |
| PATCH | `/api/v1/upstream-apis/{id}` | UpstreamApisController_update | 200 | — |
| DELETE | `/api/v1/upstream-apis/{id}` | UpstreamApisController_remove | 200 | — |
| GET | `/api/v1/api-keys` | ApiKeysController_list | 200 | Có |
| POST | `/api/v1/api-keys` | ApiKeysController_create | 201 | Có |
| PATCH | `/api/v1/api-keys/{id}/toggle` | ApiKeysController_toggle | 200 | Có |
| DELETE | `/api/v1/api-keys/{id}` | ApiKeysController_revoke | 200 | — |
| GET | `/api/v1/firewall` | FirewallController_list | 200 | — |
| POST | `/api/v1/firewall` | FirewallController_create | 201 | — |
| PATCH | `/api/v1/firewall/{id}/toggle` | FirewallController_toggle | 200 | — |
| DELETE | `/api/v1/firewall/{id}` | FirewallController_remove | 200 | — |
| GET | `/api/v1/platform/firewall` | PlatformFirewallController_list | 200 | — |
| POST | `/api/v1/platform/firewall` | PlatformFirewallController_create | 201 | — |
| PATCH | `/api/v1/platform/firewall/{id}/toggle` | PlatformFirewallController_toggle | 200 | — |
| DELETE | `/api/v1/platform/firewall/{id}` | PlatformFirewallController_remove | 200 | — |
| GET | `/api/v1/endpoint-policies` | EndpointPoliciesController_list | 200 | — |
| POST | `/api/v1/endpoint-policies` | EndpointPoliciesController_create | 201 | — |
| PATCH | `/api/v1/endpoint-policies/{id}/toggle` | EndpointPoliciesController_toggle | 200 | — |
| DELETE | `/api/v1/endpoint-policies/{id}` | EndpointPoliciesController_remove | 204 | — |
| POST | `/api/v1/endpoint-policies/mask-preview` | EndpointPoliciesController_maskPreview | 200 | — |
| GET | `/api/v1/usage/summary` | UsageController_summary | 200 | — |
| GET | `/api/v1/analytics/overview` | AnalyticsController_overview | 200 | — |
| GET | `/api/v1/analytics/mongo-summary` | AnalyticsController_mongoSummary | 200 | — |
| POST | `/api/v1/analytics/anomalies/detect` | AnalyticsController_detectAnomalies | 200 | — |
| GET | `/api/v1/traces` | TracesController_recent | 200 | — |
| GET | `/api/v1/traces/{traceId}/waterfall` | TracesController_waterfall | 200 | — |
| GET | `/api/v1/reports/admin/dashboard` | DashboardsController_admin | 200 | — |
| GET | `/api/v1/reports/developer/dashboard` | DashboardsController_developer | 200 | — |
| GET | `/api/v1/alerts` | AlertsController_list | 200 | — |
| POST | `/api/v1/alerts` | AlertsController_create | 201 | — |
| DELETE | `/api/v1/alerts/{id}` | AlertsController_remove | 200 | — |
| POST | `/api/v1/alerts/{id}/test` | AlertsController_test | 200 | — |
| GET | `/api/v1/notifications/me` | NotificationsController_mine | 200 | — |
| GET | `/api/v1/notifications/unread-count` | NotificationsController_unreadCount | 200 | — |
| PATCH | `/api/v1/notifications/{id}/read` | NotificationsController_markRead | 200 | — |
| POST | `/api/v1/notifications/read-all` | NotificationsController_markAllRead | 200 | — |
| GET | `/api/v1/audit-logs` | AuditLogsController_list | 200 | — |
| POST | `/api/v1/billing/quote` | BillingEngineController_quote | 200 | Có |
| GET | `/api/v1/products` | ProductsController_list | 200 | Có |
| POST | `/api/v1/products` | ProductsController_create | 201 | — |
| GET | `/api/v1/products/{id}` | ProductsController_get | 200 | Có |
| PUT | `/api/v1/products/{id}` | ProductsController_update | 200 | — |
| DELETE | `/api/v1/products/{id}` | ProductsController_remove | 204 | — |
| GET | `/api/v1/subscriptions/me` | SubscriptionsController_mine | 200 | Có |
| GET | `/api/v1/subscriptions/admin` | SubscriptionsController_all | 200 | — |
| POST | `/api/v1/subscriptions/{productId}` | SubscriptionsController_subscribe | 201 | Có |
| POST | `/api/v1/subscriptions/{id}/cancel` | SubscriptionsController_cancel | 200 | — |
| GET | `/api/v1/coupons` | CouponsController_list | 200 | — |
| POST | `/api/v1/coupons` | CouponsController_create | 201 | — |
| POST | `/api/v1/coupons/validate` | CouponsController_validate | 200 | — |
| DELETE | `/api/v1/coupons/{id}` | CouponsController_remove | 204 | — |
| POST | `/api/v1/invoices/generate` | InvoicesController_generate | 201 | Có |
| GET | `/api/v1/invoices/me` | InvoicesController_mine | 200 | Có |
| GET | `/api/v1/invoices/admin` | InvoicesController_all | 200 | — |
| GET | `/api/v1/invoices/export/csv` | InvoicesController_exportCsv | 200 | — |
| GET | `/api/v1/invoices/{id}/pdf` | InvoicesController_pdf | 200 | — |
| GET | `/api/v1/payments/vietqr/{invoiceId}` | PaymentsController_vietQr | 200 | Có |
| POST | `/api/v1/payments/vietqr/callback` | PaymentsController_callback | 200 | — |
| POST | `/api/v1/payments/sandbox/vietqr/{invoiceId}/simulate` | PaymentsController_simulate | 200 | — |
| GET | `/api/v1/webhooks/me` | WebhooksController_list | 200 | Có |
| POST | `/api/v1/webhooks` | WebhooksController_create | 201 | Có |
| POST | `/api/v1/webhooks/{id}/rotate-secret` | WebhooksController_rotateSecret | 200 | Có |
| DELETE | `/api/v1/webhooks/{id}` | WebhooksController_remove | 204 | — |
| POST | `/api/v1/webhooks/{id}/test` | WebhooksController_test | 200 | Có |
| GET | `/api/v1/webhooks/{id}/logs` | WebhooksController_logs | 200 | Có |
| POST | `/api/v1/support-tickets` | SupportTicketsController_create | 201 | — |
| GET | `/api/v1/support-tickets` | SupportTicketsController_list | 200 | — |
| PATCH | `/api/v1/support-tickets/{id}/transition` | SupportTicketsController_transition | 200 | — |
| POST | `/api/v1/support-tickets/{id}/comments` | SupportTicketsController_comment | 201 | — |
| GET | `/api/v1/health` | HealthController_health | 200 | — |
| GET | `/api/v1/public/status` | HealthController_publicStatus | 200 | Có |

## Chỉ mục tệp

400 tệp văn bản được Git theo dõi trước khi thêm hai tài liệu này. Số dòng tính theo nội dung trên đĩa. Ký hiệu được trích bằng biểu thức chính quy, chỉ liệt kê một số khai báo cấp cao hoặc số ca kiểm thử khai báo trực tiếp. Không dùng các số này làm kết quả chạy test.

### `.github/workflows`

- [ci-cd.yml](../.github/workflows/ci-cd.yml) · 233
### `.`

- [.gitignore](../.gitignore) · 49
### `.husky`

- [commit-msg](../.husky/commit-msg) · 1
- [pre-commit](../.husky/pre-commit) · 1
### `.`

- [README.md](../README.md) · 280
### `contracts`

- [openapi.json](../contracts/openapi.json) · 5907
### `deploy`

- [.env.prod.example](../deploy/.env.prod.example) · 22
- [Caddyfile](../deploy/Caddyfile) · 59
### `.`

- [docker-compose.prod.yml](../docker-compose.prod.yml) · 141
- [docker-compose.yml](../docker-compose.yml) · 92
### `docs/adr`

- [0001-modular-monolith-and-layering.md](../docs/adr/0001-modular-monolith-and-layering.md) · 37
- [0002-prisma-migrations-and-driver-adapter.md](../docs/adr/0002-prisma-migrations-and-driver-adapter.md) · 33
- [0003-security-baseline.md](../docs/adr/0003-security-baseline.md) · 39
- [0004-gateway-data-plane.md](../docs/adr/0004-gateway-data-plane.md) · 68
- [0005-nextjs-portal-and-api-contract.md](../docs/adr/0005-nextjs-portal-and-api-contract.md) · 52
- [0006-billing-belongs-to-the-organization.md](../docs/adr/0006-billing-belongs-to-the-organization.md) · 74
- [0007-five-languages.md](../docs/adr/0007-five-languages.md) · 85
### `docs`

- [deploy-vps.md](../docs/deploy-vps.md) · 145
### `e2e`

- [.gitignore](../e2e/.gitignore) · 3
- [.prettierrc](../e2e/.prettierrc) · 5
- [package-lock.json](../e2e/package-lock.json) · 91
- [package.json](../e2e/package.json) · 15
- [playwright.config.ts](../e2e/playwright.config.ts) · 25 · baseURL
### `e2e/tests`

- [access.spec.ts](../e2e/tests/access.spec.ts) · 21 · 3 it/test
- [api-gateway-flow.spec.ts](../e2e/tests/api-gateway-flow.spec.ts) · 98 · 5 it/test
- [env.ts](../e2e/tests/env.ts) · 11 · env, unique
- [i18n.spec.ts](../e2e/tests/i18n.spec.ts) · 28 · 2 it/test
- [mobile.spec.ts](../e2e/tests/mobile.spec.ts) · 42 · 1 it/test
### `e2e`

- [tsconfig.json](../e2e/tsconfig.json) · 12
### `loadtest`

- [README.md](../loadtest/README.md) · 54
- [gateway.k6.js](../loadtest/gateway.k6.js) · 97 · BASE, ORG, API, KEY, RATE_LIMITED_KEY, DURATION, VUS, url, allowed, rejected …
### `nginx`

- [default.conf](../nginx/default.conf) · 46
### `.`

- [package-lock.json](../package-lock.json) · 2469
- [package.json](../package.json) · 21
### `saas-api-platform-backend`

- [.dockerignore](../saas-api-platform-backend/.dockerignore) · 10
- [.env.example](../saas-api-platform-backend/.env.example) · 42
- [.lintstagedrc.json](../saas-api-platform-backend/.lintstagedrc.json) · 6
- [.prettierrc](../saas-api-platform-backend/.prettierrc) · 5
- [DEPLOYMENT.md](../saas-api-platform-backend/DEPLOYMENT.md) · 103
- [Dockerfile](../saas-api-platform-backend/Dockerfile) · 26
- [README.md](../saas-api-platform-backend/README.md) · 20
### `saas-api-platform-backend/deploy`

- [backup-postgres.bat](../saas-api-platform-backend/deploy/backup-postgres.bat) · 18
- [backup-postgres.sh](../saas-api-platform-backend/deploy/backup-postgres.sh) · 29
- [deploy.sh](../saas-api-platform-backend/deploy/deploy.sh) · 33
### `saas-api-platform-backend/deploy/grafana`

- [saas-prometheus-dashboard.json](../saas-api-platform-backend/deploy/grafana/saas-prometheus-dashboard.json) · 206
### `saas-api-platform-backend/deploy`

- [nginx.conf](../saas-api-platform-backend/deploy/nginx.conf) · 55
### `saas-api-platform-backend`

- [docker-compose.prod.yml](../saas-api-platform-backend/docker-compose.prod.yml) · 29
- [eslint.config.mjs](../saas-api-platform-backend/eslint.config.mjs) · 49
- [nest-cli.json](../saas-api-platform-backend/nest-cli.json) · 8
- [package-lock.json](../saas-api-platform-backend/package-lock.json) · 12836
- [package.json](../saas-api-platform-backend/package.json) · 120
### `saas-api-platform-backend/prisma/migrations/20261215000000_baseline`

- [migration.sql](../saas-api-platform-backend/prisma/migrations/20261215000000_baseline/migration.sql) · 573
### `saas-api-platform-backend/prisma/migrations/20261215010000_enums_and_cleanup`

- [migration.sql](../saas-api-platform-backend/prisma/migrations/20261215010000_enums_and_cleanup/migration.sql) · 66
### `saas-api-platform-backend/prisma/migrations/20261216000000_tenancy_upstream_apis_hashed_keys`

- [migration.sql](../saas-api-platform-backend/prisma/migrations/20261216000000_tenancy_upstream_apis_hashed_keys/migration.sql) · 114
### `saas-api-platform-backend/prisma/migrations/20261217000000_billing_belongs_to_organization`

- [migration.sql](../saas-api-platform-backend/prisma/migrations/20261217000000_billing_belongs_to_organization/migration.sql) · 123
### `saas-api-platform-backend/prisma/migrations/20261217100000_localized_notifications`

- [migration.sql](../saas-api-platform-backend/prisma/migrations/20261217100000_localized_notifications/migration.sql) · 5
### `saas-api-platform-backend/prisma/migrations`

- [migration_lock.toml](../saas-api-platform-backend/prisma/migrations/migration_lock.toml) · 3
### `saas-api-platform-backend/prisma`

- [schema.prisma](../saas-api-platform-backend/prisma/schema.prisma) · 514 · UserRole, UserStatus, MemberRole, MemberStatus, FirewallRuleType, TicketPriority, TicketStatus, User, ApiProduct, Subscription …
- [seed.ts](../saas-api-platform-backend/prisma/seed.ts) · 241 · prisma, SAMPLE_UPSTREAM_URL, seedPassword, upsertUser, upsertOrganization, upsertMember, main
### `saas-api-platform-backend/scripts`

- [export-openapi.ts](../saas-api-platform-backend/scripts/export-openapi.ts) · 40 · main
### `saas-api-platform-backend/src`

- [app.module.ts](../saas-api-platform-backend/src/app.module.ts) · 51 · AppModule
### `saas-api-platform-backend/src/config`

- [env.validation.ts](../saas-api-platform-backend/src/config/env.validation.ts) · 73 · DEV_JWT_SECRET, envSchema, Env, validateEnv
### `saas-api-platform-backend/src`

- [main.ts](../saas-api-platform-backend/src/main.ts) · 79 · NOT_GATEWAY, configureApp, bootstrap
### `saas-api-platform-backend/src/modules/billing/application`

- [catalog.service.spec.ts](../saas-api-platform-backend/src/modules/billing/application/catalog.service.spec.ts) · 174 · 10 it/test
- [catalog.service.ts](../saas-api-platform-backend/src/modules/billing/application/catalog.service.ts) · 234 · PRODUCTS_CACHE_KEY, PUBLIC_USER, ORG_SUMMARY, ProductView, toProductView, CatalogService
- [invoices.service.spec.ts](../saas-api-platform-backend/src/modules/billing/application/invoices.service.spec.ts) · 84 · 6 it/test
- [invoices.service.ts](../saas-api-platform-backend/src/modules/billing/application/invoices.service.ts) · 161 · PUBLIC_USER, ORG_SUMMARY, VAT_RATE, newInvoiceNumber, csvCell, InvoicesService
- [payments.service.spec.ts](../saas-api-platform-backend/src/modules/billing/application/payments.service.spec.ts) · 253 · 12 it/test
- [payments.service.ts](../saas-api-platform-backend/src/modules/billing/application/payments.service.ts) · 217 · PaymentResult, PaymentsService
### `saas-api-platform-backend/src/modules/billing`

- [billing.module.ts](../saas-api-platform-backend/src/modules/billing/billing.module.ts) · 27 · BillingModule
### `saas-api-platform-backend/src/modules/billing/domain`

- [pricing.rules.spec.ts](../saas-api-platform-backend/src/modules/billing/domain/pricing.rules.spec.ts) · 34 · 2 it/test
- [pricing.rules.ts](../saas-api-platform-backend/src/modules/billing/domain/pricing.rules.ts) · 109 · PlanType, INCLUDED_MONTHLY_REQUESTS, billingPeriodStart, BillingQuoteInput, BillingQuoteResult, PricingRules
- [vietqr.rules.spec.ts](../saas-api-platform-backend/src/modules/billing/domain/vietqr.rules.spec.ts) · 33 · 4 it/test
- [vietqr.rules.ts](../saas-api-platform-backend/src/modules/billing/domain/vietqr.rules.ts) · 40 · INVOICE_CODE_PATTERN, VietQrRules
### `saas-api-platform-backend/src/modules/billing/presentation/http`

- [billing.controllers.ts](../saas-api-platform-backend/src/modules/billing/presentation/http/billing.controllers.ts) · 271 · BillingEngineController, ProductsController, SubscriptionsController, CouponsController, InvoicesController, PaymentsController
### `saas-api-platform-backend/src/modules/billing/presentation/http/dto`

- [billing.dto.ts](../saas-api-platform-backend/src/modules/billing/presentation/http/dto/billing.dto.ts) · 150 · PLAN_TYPES, upper, CalculateQuoteDto, UpsertProductDto, CreateCouponDto, ValidateCouponDto, VietQrCallbackDto
- [billing.responses.ts](../saas-api-platform-backend/src/modules/billing/presentation/http/dto/billing.responses.ts) · 188 · ProductResponse, TierLineResponse, QuoteResponse, PublicUserResponse, SubscriptionResponse, INVOICE_STATUSES, InvoiceResponse, VietQrResponse
### `saas-api-platform-backend/src/modules/billing/presentation/http/guards`

- [payment-signature.guard.ts](../saas-api-platform-backend/src/modules/billing/presentation/http/guards/payment-signature.guard.ts) · 34 · PaymentSignatureGuard
### `saas-api-platform-backend/src/modules/gateway/application`

- [api-keys.service.spec.ts](../saas-api-platform-backend/src/modules/gateway/application/api-keys.service.spec.ts) · 112 · 5 it/test
- [api-keys.service.ts](../saas-api-platform-backend/src/modules/gateway/application/api-keys.service.ts) · 114 · ApiKeyView, toView, ApiKeysService
- [gateway-policies.service.ts](../saas-api-platform-backend/src/modules/gateway/application/gateway-policies.service.ts) · 128 · FirewallScope, GatewayPoliciesService
- [ports.ts](../saas-api-platform-backend/src/modules/gateway/application/ports.ts) · 52 · RATE_LIMITER, RateLimitDecision, RateLimiter, UPSTREAM_CLIENT, HeaderMap, UpstreamRequest, UpstreamResponse, UpstreamFailure, UpstreamError, UpstreamClient
- [proxy.service.spec.ts](../saas-api-platform-backend/src/modules/gateway/application/proxy.service.spec.ts) · 403 · 18 it/test
- [proxy.service.ts](../saas-api-platform-backend/src/modules/gateway/application/proxy.service.ts) · 364 · CIRCUIT_BREAKERS, MAX_REQUEST_BYTES, MAX_BUFFERED_BYTES, HOP_BY_HOP, STRIPPED_REQUEST, STRIPPED_RESPONSE, ProxyInput, ProxyOutput, ProxyTrace, CachedResponse …
- [upstream-apis.service.ts](../saas-api-platform-backend/src/modules/gateway/application/upstream-apis.service.ts) · 117 · UpstreamApisService
- [usage-recorder.service.spec.ts](../saas-api-platform-backend/src/modules/gateway/application/usage-recorder.service.spec.ts) · 139 · 8 it/test
- [usage-recorder.service.ts](../saas-api-platform-backend/src/modules/gateway/application/usage-recorder.service.ts) · 112 · CompletedRequest, UsageRecorder
- [usage.service.ts](../saas-api-platform-backend/src/modules/gateway/application/usage.service.ts) · 81 · TotalsRow, PerApiRow, UsageService
### `saas-api-platform-backend/src/modules/gateway/domain`

- [api-key.rules.ts](../saas-api-platform-backend/src/modules/gateway/domain/api-key.rules.ts) · 48 · KEY_PATTERN, ApiKeyRules
- [cidr-matcher.rules.spec.ts](../saas-api-platform-backend/src/modules/gateway/domain/cidr-matcher.rules.spec.ts) · 39 · 3 it/test
- [cidr-matcher.rules.ts](../saas-api-platform-backend/src/modules/gateway/domain/cidr-matcher.rules.ts) · 64 · FirewallRuleSpec, CidrMatcherRules
- [circuit-breaker.spec.ts](../saas-api-platform-backend/src/modules/gateway/domain/circuit-breaker.spec.ts) · 77 · 7 it/test
- [circuit-breaker.ts](../saas-api-platform-backend/src/modules/gateway/domain/circuit-breaker.ts) · 84 · BreakerState, BreakerOptions, CircuitBreaker, CircuitBreakerRegistry
- [gateway-rules.spec.ts](../saas-api-platform-backend/src/modules/gateway/domain/gateway-rules.spec.ts) · 123 · 10 it/test
- [path.rules.ts](../saas-api-platform-backend/src/modules/gateway/domain/path.rules.ts) · 70 · InvalidPathError, normalizeProxyPath, buildUpstreamUrl, matchesPathPattern, PolicyLike, pickPolicy
- [token-bucket.rules.ts](../saas-api-platform-backend/src/modules/gateway/domain/token-bucket.rules.ts) · 57 · BucketState, BucketDecision, BucketParams, bucketForLimit, takeToken
### `saas-api-platform-backend/src/modules/gateway`

- [gateway.module.ts](../saas-api-platform-backend/src/modules/gateway/gateway.module.ts) · 51 · GatewayModule
### `saas-api-platform-backend/src/modules/gateway/infrastructure`

- [gateway-config.repository.ts](../saas-api-platform-backend/src/modules/gateway/infrastructure/gateway-config.repository.ts) · 171 · CachedRoute, CachedApiKey, CachedFirewallRule, CachedPolicy, TTL_SECONDS, MISSING, Cached, GatewayConfigRepository, isMissing
- [redis-token-bucket.limiter.spec.ts](../saas-api-platform-backend/src/modules/gateway/infrastructure/redis-token-bucket.limiter.spec.ts) · 46 · 2 it/test
- [redis-token-bucket.limiter.ts](../saas-api-platform-backend/src/modules/gateway/infrastructure/redis-token-bucket.limiter.ts) · 94 · TOKEN_BUCKET_LUA, RedisTokenBucketLimiter
- [undici-upstream.client.ts](../saas-api-platform-backend/src/modules/gateway/infrastructure/undici-upstream.client.ts) · 76 · UndiciUpstreamClient
### `saas-api-platform-backend/src/modules/gateway/presentation/http/dto`

- [gateway.dto.ts](../saas-api-platform-backend/src/modules/gateway/presentation/http/dto/gateway.dto.ts) · 182 · CIDR_V4, SLUG, HTTP_METHODS, trim, CreateUpstreamApiDto, UpdateUpstreamApiDto, CreateApiKeyDto, CreateFirewallRuleDto, CreateEndpointPolicyDto, ListPoliciesQuery …
- [gateway.responses.ts](../saas-api-platform-backend/src/modules/gateway/presentation/http/dto/gateway.responses.ts) · 52 · ApiKeyResponse, CreatedApiKeyResponse
### `saas-api-platform-backend/src/modules/gateway/presentation/http`

- [gateway-control.controllers.ts](../saas-api-platform-backend/src/modules/gateway/presentation/http/gateway-control.controllers.ts) · 238 · UpstreamApisController, ApiKeysController, FirewallController, PlatformFirewallController, EndpointPoliciesController, UsageController
- [gateway-proxy.controller.ts](../saas-api-platform-backend/src/modules/gateway/presentation/http/gateway-proxy.controller.ts) · 86 · GatewayProxyController
### `saas-api-platform-backend/src/modules/health`

- [health.controller.ts](../saas-api-platform-backend/src/modules/health/health.controller.ts) · 107 · ComponentCheck, timed, HealthController
- [health.module.ts](../saas-api-platform-backend/src/modules/health/health.module.ts) · 9 · HealthModule
- [health.responses.ts](../saas-api-platform-backend/src/modules/health/health.responses.ts) · 48 · COMPONENT_STATUSES, ComponentStatus, OVERALL_STATUSES, OverallStatus, ServiceStatusResponse, PublicStatusResponse
### `saas-api-platform-backend/src/modules/identity/application`

- [auth.service.spec.ts](../saas-api-platform-backend/src/modules/identity/application/auth.service.spec.ts) · 263 · 17 it/test
- [auth.service.ts](../saas-api-platform-backend/src/modules/identity/application/auth.service.ts) · 271 · BCRYPT_COST, DUMMY_HASH, SessionView, IssuedSession, makeOrgSlug, MembershipWithOrg, AuthService
- [organizations.service.ts](../saas-api-platform-backend/src/modules/identity/application/organizations.service.ts) · 157 · MEMBER_USER, OrganizationsService
- [users.service.ts](../saas-api-platform-backend/src/modules/identity/application/users.service.ts) · 66 · PublicUser, toPublicUser, UsersService
### `saas-api-platform-backend/src/modules/identity`

- [identity.module.ts](../saas-api-platform-backend/src/modules/identity/identity.module.ts) · 25 · IdentityModule
### `saas-api-platform-backend/src/modules/identity/infrastructure`

- [refresh-token.store.spec.ts](../saas-api-platform-backend/src/modules/identity/infrastructure/refresh-token.store.spec.ts) · 83 · 7 it/test
- [refresh-token.store.ts](../saas-api-platform-backend/src/modules/identity/infrastructure/refresh-token.store.ts) · 123 · StoredSession, RefreshSession, RefreshTokenError, hash, RefreshTokenStore
### `saas-api-platform-backend/src/modules/identity/presentation/http`

- [auth.controller.ts](../saas-api-platform-backend/src/modules/identity/presentation/http/auth.controller.ts) · 137 · REFRESH_COOKIE, AuthController
### `saas-api-platform-backend/src/modules/identity/presentation/http/dto`

- [auth.dto.ts](../saas-api-platform-backend/src/modules/identity/presentation/http/dto/auth.dto.ts) · 43 · PASSWORD_RULE, PASSWORD_MESSAGE, normalizeEmail, RegisterDto, LoginDto
- [auth.responses.ts](../saas-api-platform-backend/src/modules/identity/presentation/http/dto/auth.responses.ts) · 44 · OrganizationSummaryResponse, AuthSessionResponse
- [organization.dto.ts](../saas-api-platform-backend/src/modules/identity/presentation/http/dto/organization.dto.ts) · 36 · CreateOrganizationDto, SwitchOrganizationDto, InviteMemberDto, UpdateMemberRoleDto
- [user.dto.ts](../saas-api-platform-backend/src/modules/identity/presentation/http/dto/user.dto.ts) · 24 · UpdateProfileDto, ChangePasswordDto
### `saas-api-platform-backend/src/modules/identity/presentation/http`

- [organizations.controller.ts](../saas-api-platform-backend/src/modules/identity/presentation/http/organizations.controller.ts) · 81 · OrganizationsController, TeamsController
- [users.controller.ts](../saas-api-platform-backend/src/modules/identity/presentation/http/users.controller.ts) · 44 · UsersController
### `saas-api-platform-backend/src/modules/observability/application`

- [alerts-notifications.service.ts](../saas-api-platform-backend/src/modules/observability/application/alerts-notifications.service.ts) · 126 · AlertsService, NotificationsService, AuditLogService
- [analytics.service.spec.ts](../saas-api-platform-backend/src/modules/observability/application/analytics.service.spec.ts) · 76 · 3 it/test
- [analytics.service.ts](../saas-api-platform-backend/src/modules/observability/application/analytics.service.ts) · 165 · HourlyRow, EndpointRow, AnalyticsService
- [dashboard.service.ts](../saas-api-platform-backend/src/modules/observability/application/dashboard.service.ts) · 85 · PUBLIC_USER_FIELDS, DashboardService
- [usage-alert-evaluator.spec.ts](../saas-api-platform-backend/src/modules/observability/application/usage-alert-evaluator.spec.ts) · 150 · 6 it/test
- [usage-alert-evaluator.ts](../saas-api-platform-backend/src/modules/observability/application/usage-alert-evaluator.ts) · 120 · LOCK_KEY, LOCK_SECONDS, UsageAlertEvaluator
### `saas-api-platform-backend/src/modules/observability/domain`

- [usage-alert.rules.spec.ts](../saas-api-platform-backend/src/modules/observability/domain/usage-alert.rules.spec.ts) · 37 · 6 it/test
- [usage-alert.rules.ts](../saas-api-platform-backend/src/modules/observability/domain/usage-alert.rules.ts) · 25 · UsageAlertCheck, usagePercent, shouldNotify
### `saas-api-platform-backend/src/modules/observability`

- [observability.module.ts](../saas-api-platform-backend/src/modules/observability/observability.module.ts) · 40 · ObservabilityModule
### `saas-api-platform-backend/src/modules/observability/presentation/http/dto`

- [observability.dto.ts](../saas-api-platform-backend/src/modules/observability/presentation/http/dto/observability.dto.ts) · 51 · ALERT_CHANNELS, CreateUsageAlertDto, DetectAnomaliesDto
### `saas-api-platform-backend/src/modules/observability/presentation/http`

- [observability.controllers.ts](../saas-api-platform-backend/src/modules/observability/presentation/http/observability.controllers.ts) · 175 · AnalyticsController, TracesController, DashboardsController, AlertsController, NotificationsController, AuditLogsController
### `saas-api-platform-backend/src/modules/observability/telemetry/domain`

- [anomaly-detector.rules.spec.ts](../saas-api-platform-backend/src/modules/observability/telemetry/domain/anomaly-detector.rules.spec.ts) · 11 · 1 it/test
- [anomaly-detector.rules.ts](../saas-api-platform-backend/src/modules/observability/telemetry/domain/anomaly-detector.rules.ts) · 45 · LatencyAnomalyResult, AnomalyDetectorRules
### `saas-api-platform-backend/src/modules/observability/telemetry/schemas`

- [gateway-event-log.schema.ts](../saas-api-platform-backend/src/modules/observability/telemetry/schemas/gateway-event-log.schema.ts) · 41 · GatewayEventLogDocument, GatewayEventLog, GatewayEventLogSchema
### `saas-api-platform-backend/src/modules/observability/telemetry`

- [telemetry-mongo.service.spec.ts](../saas-api-platform-backend/src/modules/observability/telemetry/telemetry-mongo.service.spec.ts) · 35 · 1 it/test
- [telemetry-mongo.service.ts](../saas-api-platform-backend/src/modules/observability/telemetry/telemetry-mongo.service.ts) · 161 · TelemetryEventInput, TelemetryMongoService
### `saas-api-platform-backend/src/modules/support/application/ports`

- [support-ticket.repository.port.ts](../saas-api-platform-backend/src/modules/support/application/ports/support-ticket.repository.port.ts) · 53 · SUPPORT_TICKET_REPOSITORY, CreateSupportTicketRecord, ListSupportTicketsFilter, SupportTicketRepositoryPort
### `saas-api-platform-backend/src/modules/support/application/use-cases`

- [support-ticket.use-cases.spec.ts](../saas-api-platform-backend/src/modules/support/application/use-cases/support-ticket.use-cases.spec.ts) · 227 · 12 it/test
- [support-ticket.use-cases.ts](../saas-api-platform-backend/src/modules/support/application/use-cases/support-ticket.use-cases.ts) · 185 · CreateSupportTicketUseCase, TransitionTicketStatusUseCase, ListSupportTicketsUseCase, AddTicketCommentUseCase
### `saas-api-platform-backend/src/modules/support/domain`

- [support-ticket.entity.ts](../saas-api-platform-backend/src/modules/support/domain/support-ticket.entity.ts) · 32 · TicketPriority, TicketStatus, SupportTicketCommentEntity, SupportTicketEntity
- [ticket-sla.rules.spec.ts](../saas-api-platform-backend/src/modules/support/domain/ticket-sla.rules.spec.ts) · 73 · 4 it/test
- [ticket-sla.rules.ts](../saas-api-platform-backend/src/modules/support/domain/ticket-sla.rules.ts) · 59 · SLA_MINUTES_BY_PRIORITY, ALLOWED_TRANSITIONS, TicketSlaRules
### `saas-api-platform-backend/src/modules/support/infrastructure/persistence`

- [prisma-support-ticket.repository.ts](../saas-api-platform-backend/src/modules/support/infrastructure/persistence/prisma-support-ticket.repository.ts) · 132 · PrismaSupportTicketRepository
### `saas-api-platform-backend/src/modules/support/presentation/http/dto`

- [support-ticket.request.ts](../saas-api-platform-backend/src/modules/support/presentation/http/dto/support-ticket.request.ts) · 64 · CreateSupportTicketRequest, TransitionTicketStatusRequest, AddTicketCommentRequest, ListSupportTicketsQuery
### `saas-api-platform-backend/src/modules/support/presentation/http`

- [support-tickets.controller.ts](../saas-api-platform-backend/src/modules/support/presentation/http/support-tickets.controller.ts) · 107 · SupportTicketsController
### `saas-api-platform-backend/src/modules/support`

- [support.module.ts](../saas-api-platform-backend/src/modules/support/support.module.ts) · 22 · SupportModule
### `saas-api-platform-backend/src/modules/webhooks/application`

- [webhooks.service.spec.ts](../saas-api-platform-backend/src/modules/webhooks/application/webhooks.service.spec.ts) · 144 · 9 it/test
- [webhooks.service.ts](../saas-api-platform-backend/src/modules/webhooks/application/webhooks.service.ts) · 169 · WebhookEndpointView, toWebhookView, WebhooksService
### `saas-api-platform-backend/src/modules/webhooks/domain`

- [webhook-events.spec.ts](../saas-api-platform-backend/src/modules/webhooks/domain/webhook-events.spec.ts) · 20 · 1 it/test
- [webhook-events.ts](../saas-api-platform-backend/src/modules/webhooks/domain/webhook-events.ts) · 14 · WEBHOOK_EVENTS, WebhookEvent, EVENT, EVENT_LIST_PATTERN, subscribesTo
### `saas-api-platform-backend/src/modules/webhooks/infrastructure`

- [webhook-dispatcher.ts](../saas-api-platform-backend/src/modules/webhooks/infrastructure/webhook-dispatcher.ts) · 129 · WebhookJob, DELIVERY_TIMEOUT_MS, MAX_STORED_RESPONSE, signWebhook, WebhookDispatcher
### `saas-api-platform-backend/src/modules/webhooks/presentation/http/dto`

- [webhook.dto.ts](../saas-api-platform-backend/src/modules/webhooks/presentation/http/dto/webhook.dto.ts) · 23 · CreateWebhookDto
- [webhook.responses.ts](../saas-api-platform-backend/src/modules/webhooks/presentation/http/dto/webhook.responses.ts) · 72 · WebhookEndpointResponse, WebhookWithSecretResponse, WebhookDeliveryLogResponse
### `saas-api-platform-backend/src/modules/webhooks/presentation/http`

- [webhooks.controller.ts](../saas-api-platform-backend/src/modules/webhooks/presentation/http/webhooks.controller.ts) · 82 · WebhooksController
### `saas-api-platform-backend/src/modules/webhooks`

- [webhooks.module.ts](../saas-api-platform-backend/src/modules/webhooks/webhooks.module.ts) · 11 · WebhooksModule
### `saas-api-platform-backend/src/shared/audit`

- [audit.service.ts](../saas-api-platform-backend/src/shared/audit/audit.service.ts) · 49 · AuditEntry, AuditService
### `saas-api-platform-backend/src/shared/auth`

- [auth-user.ts](../saas-api-platform-backend/src/shared/auth/auth-user.ts) · 15 · AuthUser
- [decorators.ts](../saas-api-platform-backend/src/shared/auth/decorators.ts) · 25 · IS_PUBLIC_KEY, ROLES_KEY, PERMISSIONS_KEY, Public, Roles, RequirePermission, CurrentUser
- [guards.spec.ts](../saas-api-platform-backend/src/shared/auth/guards.spec.ts) · 68 · 7 it/test
- [guards.ts](../saas-api-platform-backend/src/shared/auth/guards.ts) · 65 · isPublic, JwtAuthGuard, RolesGuard, PermissionsGuard
- [jwt.strategy.ts](../saas-api-platform-backend/src/shared/auth/jwt.strategy.ts) · 52 · AccessTokenClaims, JwtStrategy
- [permissions.spec.ts](../saas-api-platform-backend/src/shared/auth/permissions.spec.ts) · 53 · 6 it/test
- [permissions.ts](../saas-api-platform-backend/src/shared/auth/permissions.ts) · 77 · ORG_PERMISSIONS, PLATFORM_PERMISSIONS, OrgPermission, PlatformPermission, Permission, READ_ONLY, ROLE_PERMISSIONS, permissionsFor, hasPermissions
### `saas-api-platform-backend/src/shared/http`

- [api-response.spec.ts](../saas-api-platform-backend/src/shared/http/api-response.spec.ts) · 29 · 3 it/test
- [api-response.ts](../saas-api-platform-backend/src/shared/http/api-response.ts) · 74 · ApiResponse, PageResponse, normalizeJson, ok, toPageResponse
- [app-exception.ts](../saas-api-platform-backend/src/shared/http/app-exception.ts) · 18 · AppException
- [openapi.ts](../saas-api-platform-backend/src/shared/http/openapi.ts) · 70 · ApiEnvelopeDto, ApiOkEnvelope, buildOpenApiDocument
- [pagination.dto.ts](../saas-api-platform-backend/src/shared/http/pagination.dto.ts) · 25 · PaginationQueryDto
- [problem-details.filter.spec.ts](../saas-api-platform-backend/src/shared/http/problem-details.filter.spec.ts) · 105 · 7 it/test
- [problem-details.filter.ts](../saas-api-platform-backend/src/shared/http/problem-details.filter.ts) · 124 · ProblemDetails, DEFAULT_CODES, MappedError, ProblemDetailsFilter
- [request-context.middleware.ts](../saas-api-platform-backend/src/shared/http/request-context.middleware.ts) · 31 · CORRELATION_ID_PATTERN, RequestContextMiddleware
- [request-context.ts](../saas-api-platform-backend/src/shared/http/request-context.ts) · 34 · RequestContextStore, storage, RequestContext
### `saas-api-platform-backend/src/shared/i18n`

- [i18n.service.ts](../saas-api-platform-backend/src/shared/i18n/i18n.service.ts) · 11 · I18nService
- [locales.spec.ts](../saas-api-platform-backend/src/shared/i18n/locales.spec.ts) · 22
- [locales.ts](../saas-api-platform-backend/src/shared/i18n/locales.ts) · 33 · SUPPORTED_LOCALES, Locale, DEFAULT_LOCALE, isLocale, resolveLocale
### `saas-api-platform-backend/src/shared/i18n/messages`

- [en.ts](../saas-api-platform-backend/src/shared/i18n/messages/en.ts) · 135 · en
- [ja.ts](../saas-api-platform-backend/src/shared/i18n/messages/ja.ts) · 136 · ja
- [ko.ts](../saas-api-platform-backend/src/shared/i18n/messages/ko.ts) · 135 · ko
- [vi.ts](../saas-api-platform-backend/src/shared/i18n/messages/vi.ts) · 151 · vi, MessageKey, Messages
- [zh.ts](../saas-api-platform-backend/src/shared/i18n/messages/zh.ts) · 133 · zh
### `saas-api-platform-backend/src/shared/i18n`

- [notifications.ts](../saas-api-platform-backend/src/shared/i18n/notifications.ts) · 42 · NotificationKey, notificationContent, StoredNotification, localizeNotification
- [translate.spec.ts](../saas-api-platform-backend/src/shared/i18n/translate.spec.ts) · 68 · 4 it/test
- [translate.ts](../saas-api-platform-backend/src/shared/i18n/translate.ts) · 25 · MessageParams, CATALOGS, t
### `saas-api-platform-backend/src/shared/logger`

- [winston.logger.ts](../saas-api-platform-backend/src/shared/logger/winston.logger.ts) · 31 · AppWinstonLogger
### `saas-api-platform-backend/src/shared/net`

- [ip-ranges.spec.ts](../saas-api-platform-backend/src/shared/net/ip-ranges.spec.ts) · 60 · 2 it/test
- [ip-ranges.ts](../saas-api-platform-backend/src/shared/net/ip-ranges.ts) · 52 · BLOCKED_V4, ipv4ToInt, inV4Range, isPrivateIp
- [safe-http.spec.ts](../saas-api-platform-backend/src/shared/net/safe-http.spec.ts) · 54 · 5 it/test
- [safe-http.ts](../saas-api-platform-backend/src/shared/net/safe-http.ts) · 96 · UnsafeDestinationError, DestinationPolicy, parseHostList, assertSafeUrl, createSafeAgent
### `saas-api-platform-backend/src/shared/prisma`

- [prisma.service.ts](../saas-api-platform-backend/src/shared/prisma/prisma.service.ts) · 25 · PrismaService
### `saas-api-platform-backend/src/shared/realtime`

- [realtime.gateway.ts](../saas-api-platform-backend/src/shared/realtime/realtime.gateway.ts) · 78 · LiveGatewayLog, orgRoom, userRoom, PLATFORM_ROOM, RealtimeGateway
### `saas-api-platform-backend/src/shared/redis`

- [redis.service.spec.ts](../saas-api-platform-backend/src/shared/redis/redis.service.spec.ts) · 26 · 1 it/test
- [redis.service.ts](../saas-api-platform-backend/src/shared/redis/redis.service.ts) · 181 · sha256, MemoryEntry, RedisService
### `saas-api-platform-backend/src/shared`

- [shared.module.ts](../saas-api-platform-backend/src/shared/shared.module.ts) · 21 · SharedModule
### `saas-api-platform-backend/src/shared/utils`

- [crypto.util.spec.ts](../saas-api-platform-backend/src/shared/utils/crypto.util.spec.ts) · 26 · 3 it/test
- [crypto.util.ts](../saas-api-platform-backend/src/shared/utils/crypto.util.ts) · 30 · generateSecretKey, maskApiKey, signHmacSha256, maskPiiData
### `saas-api-platform-backend/test`

- [contract.e2e-spec.ts](../saas-api-platform-backend/test/contract.e2e-spec.ts) · 141 · 1 it/test
- [foundation.e2e-spec.ts](../saas-api-platform-backend/test/foundation.e2e-spec.ts) · 477 · 17 it/test
- [gateway.e2e-spec.ts](../saas-api-platform-backend/test/gateway.e2e-spec.ts) · 507 · 11 it/test
- [global-setup.ts](../saas-api-platform-backend/test/global-setup.ts) · 61 · MIGRATIONS_DIR, withClient, globalSetup
- [helpers.ts](../saas-api-platform-backend/test/helpers.ts) · 65 · createTestApp, resetDatabase, registerAndLogin, createAdminAndLogin
- [jest-e2e.json](../saas-api-platform-backend/test/jest-e2e.json) · 12
- [test-env.ts](../saas-api-platform-backend/test/test-env.ts) · 18
- [upstream-stub.ts](../saas-api-platform-backend/test/upstream-stub.ts) · 57 · UpstreamStub, startUpstreamStub
### `saas-api-platform-backend`

- [tsconfig.build.json](../saas-api-platform-backend/tsconfig.build.json) · 13
- [tsconfig.json](../saas-api-platform-backend/tsconfig.json) · 21
- [tsconfig.seed.json](../saas-api-platform-backend/tsconfig.seed.json) · 11
### `saas-api-platform-frontend`

- [.dockerignore](../saas-api-platform-frontend/.dockerignore) · 10
- [.lintstagedrc.json](../saas-api-platform-frontend/.lintstagedrc.json) · 6
- [.prettierrc](../saas-api-platform-frontend/.prettierrc) · 5
- [Dockerfile](../saas-api-platform-frontend/Dockerfile) · 31
- [README.md](../saas-api-platform-frontend/README.md) · 89
- [angular.json](../saas-api-platform-frontend/angular.json) · 84
- [eslint.config.js](../saas-api-platform-frontend/eslint.config.js) · 33 · eslint, tseslint, angular, prettier
- [jest.config.js](../saas-api-platform-frontend/jest.config.js) · 14
- [nginx.conf](../saas-api-platform-frontend/nginx.conf) · 31
- [package-lock.json](../saas-api-platform-frontend/package-lock.json) · 18877
- [package.json](../saas-api-platform-frontend/package.json) · 52
### `saas-api-platform-frontend/public`

- [.gitkeep](../saas-api-platform-frontend/public/.gitkeep) · 1
### `saas-api-platform-frontend`

- [setup-jest.ts](../saas-api-platform-frontend/setup-jest.ts) · 3
### `saas-api-platform-frontend/src/app`

- [app.component.ts](../saas-api-platform-frontend/src/app/app.component.ts) · 16 · AppComponent
- [app.config.ts](../saas-api-platform-frontend/src/app/app.config.ts) · 43 · appConfig
- [app.routes.ts](../saas-api-platform-frontend/src/app/app.routes.ts) · 192 · routes
### `saas-api-platform-frontend/src/app/core/api`

- [index.ts](../saas-api-platform-frontend/src/app/core/api/index.ts) · 8 · Schemas
- [schema.d.ts](../saas-api-platform-frontend/src/app/core/api/schema.d.ts) · 3904 · paths, webhooks, components, operations
### `saas-api-platform-frontend/src/app/core/components`

- [language-picker.component.ts](../saas-api-platform-frontend/src/app/core/components/language-picker.component.ts) · 61 · LanguagePickerComponent
- [org-switcher.component.ts](../saas-api-platform-frontend/src/app/core/components/org-switcher.component.ts) · 83 · OrgSwitcherComponent
- [pagination.component.ts](../saas-api-platform-frontend/src/app/core/components/pagination.component.ts) · 146 · PaginationComponent
- [toast-container.component.ts](../saas-api-platform-frontend/src/app/core/components/toast-container.component.ts) · 136 · ToastContainerComponent
- [traffic-chart.component.ts](../saas-api-platform-frontend/src/app/core/components/traffic-chart.component.ts) · 202 · WIDTH, HEIGHT, TrafficChartComponent
### `saas-api-platform-frontend/src/app/core/directives`

- [has-permission.directive.ts](../saas-api-platform-frontend/src/app/core/directives/has-permission.directive.ts) · 33 · HasPermissionDirective
### `saas-api-platform-frontend/src/app/core/guards`

- [auth.guard.spec.ts](../saas-api-platform-frontend/src/app/core/guards/auth.guard.spec.ts) · 59 · 4 it/test
- [auth.guard.ts](../saas-api-platform-frontend/src/app/core/guards/auth.guard.ts) · 31 · authGuard, adminGuard, permissionGuard, guestGuard
### `saas-api-platform-frontend/src/app/core/i18n`

- [en.json](../saas-api-platform-frontend/src/app/core/i18n/en.json) · 575
- [ja.json](../saas-api-platform-frontend/src/app/core/i18n/ja.json) · 575
- [ko.json](../saas-api-platform-frontend/src/app/core/i18n/ko.json) · 575
- [vi.json](../saas-api-platform-frontend/src/app/core/i18n/vi.json) · 575
- [zh.json](../saas-api-platform-frontend/src/app/core/i18n/zh.json) · 575
### `saas-api-platform-frontend/src/app/core/interceptors`

- [correlation-id.interceptor.ts](../saas-api-platform-frontend/src/app/core/interceptors/correlation-id.interceptor.ts) · 11 · correlationIdInterceptor
- [jwt.interceptor.spec.ts](../saas-api-platform-frontend/src/app/core/interceptors/jwt.interceptor.spec.ts) · 100 · 5 it/test
- [jwt.interceptor.ts](../saas-api-platform-frontend/src/app/core/interceptors/jwt.interceptor.ts) · 47 · isExcluded, withToken, jwtInterceptor
- [language.interceptor.spec.ts](../saas-api-platform-frontend/src/app/core/interceptors/language.interceptor.spec.ts) · 24 · 1 it/test
- [language.interceptor.ts](../saas-api-platform-frontend/src/app/core/interceptors/language.interceptor.ts) · 10 · languageInterceptor
### `saas-api-platform-frontend/src/app/core/models`

- [billing.ts](../saas-api-platform-frontend/src/app/core/models/billing.ts) · 23 · Product, PlanType, Subscription, Invoice, VietQrResponse, UpsertProductDto, CreateCouponDto, Coupon
- [common.ts](../saas-api-platform-frontend/src/app/core/models/common.ts) · 22 · ApiResponse, PageResponse
- [gateway.ts](../saas-api-platform-frontend/src/app/core/models/gateway.ts) · 32 · ApiKeyItem, CreatedApiKey, CreateApiKeyDto, IpFirewallRule, CreateFirewallDto, EndpointPolicy, CreateEndpointPolicyDto
- [identity.ts](../saas-api-platform-frontend/src/app/core/models/identity.ts) · 42 · User, MemberRole, OrganizationSummary, AuthSession, TeamMember, Organization, TeamInviteDto
- [index.ts](../saas-api-platform-frontend/src/app/core/models/index.ts) · 8
- [observability.ts](../saas-api-platform-frontend/src/app/core/models/observability.ts) · 130 · PublicServiceStatus, PublicStatusData, AdminDashboard, DeveloperDashboard, AuditLog, AppNotification, UnreadCount, UsageAlert, CreateAlertDto, TimeSeriesPoint …
- [webhooks.ts](../saas-api-platform-frontend/src/app/core/models/webhooks.ts) · 6 · WebhookEndpoint, WebhookWithSecret, WebhookDeliveryLog
### `saas-api-platform-frontend/src/app/core/pipes`

- [localized-date.pipe.ts](../saas-api-platform-frontend/src/app/core/pipes/localized-date.pipe.ts) · 27 · LocalizedDatePipe
### `saas-api-platform-frontend/src/app/core/services`

- [alert.service.ts](../saas-api-platform-frontend/src/app/core/services/alert.service.ts) · 29 · AlertService
- [analytics.service.ts](../saas-api-platform-frontend/src/app/core/services/analytics.service.ts) · 17 · AnalyticsService
- [audit.service.ts](../saas-api-platform-frontend/src/app/core/services/audit.service.ts) · 23 · AuditService
- [auth.service.spec.ts](../saas-api-platform-frontend/src/app/core/services/auth.service.spec.ts) · 111 · 8 it/test
- [auth.service.ts](../saas-api-platform-frontend/src/app/core/services/auth.service.ts) · 131 · AuthService
- [billing-engine.service.ts](../saas-api-platform-frontend/src/app/core/services/billing-engine.service.ts) · 37 · BillingQuoteResult, BillingEngineService
- [coupon.service.ts](../saas-api-platform-frontend/src/app/core/services/coupon.service.ts) · 30 · CouponService
- [endpoint-policy.service.ts](../saas-api-platform-frontend/src/app/core/services/endpoint-policy.service.ts) · 44 · EndpointPolicyService
- [firewall.service.ts](../saas-api-platform-frontend/src/app/core/services/firewall.service.ts) · 41 · FirewallScope, FirewallService
- [invoice.service.ts](../saas-api-platform-frontend/src/app/core/services/invoice.service.ts) · 56 · InvoiceService
- [notification.service.ts](../saas-api-platform-frontend/src/app/core/services/notification.service.ts) · 64 · NotificationService
- [product.service.ts](../saas-api-platform-frontend/src/app/core/services/product.service.ts) · 34 · ProductService
- [realtime-socket.service.ts](../saas-api-platform-frontend/src/app/core/services/realtime-socket.service.ts) · 83 · LiveGatewayLogEvent, RealtimeSocketService
- [report.service.ts](../saas-api-platform-frontend/src/app/core/services/report.service.ts) · 22 · ReportService
- [status.service.ts](../saas-api-platform-frontend/src/app/core/services/status.service.ts) · 17 · StatusService
- [subscription.service.ts](../saas-api-platform-frontend/src/app/core/services/subscription.service.ts) · 35 · SubscriptionService
- [support-ticket.service.ts](../saas-api-platform-frontend/src/app/core/services/support-ticket.service.ts) · 72 · SupportTicketComment, SupportTicket, SupportTicketListResponse, SupportTicketService
- [team.service.ts](../saas-api-platform-frontend/src/app/core/services/team.service.ts) · 31 · TeamService
- [toast.service.ts](../saas-api-platform-frontend/src/app/core/services/toast.service.ts) · 104 · ToastType, ToastItem, ToastService
- [tracing.service.ts](../saas-api-platform-frontend/src/app/core/services/tracing.service.ts) · 23 · TracingService
- [translation.service.spec.ts](../saas-api-platform-frontend/src/app/core/services/translation.service.spec.ts) · 118 · 6 it/test
- [translation.service.ts](../saas-api-platform-frontend/src/app/core/services/translation.service.ts) · 88 · LANGUAGES, Language, Dictionary, STORAGE_KEY, CODES, LOADERS, initialLanguage, TranslationService
- [user.service.ts](../saas-api-platform-frontend/src/app/core/services/user.service.ts) · 35 · UserService
- [webhook.service.ts](../saas-api-platform-frontend/src/app/core/services/webhook.service.ts) · 41 · WebhookService
### `saas-api-platform-frontend/src/app/features/admin/admin-dashboard`

- [admin-dashboard.component.ts](../saas-api-platform-frontend/src/app/features/admin/admin-dashboard/admin-dashboard.component.ts) · 138 · AdminDashboardComponent
### `saas-api-platform-frontend/src/app/features/admin/audit-logs`

- [audit-logs.component.ts](../saas-api-platform-frontend/src/app/features/admin/audit-logs/audit-logs.component.ts) · 113 · AdminAuditLogsComponent
### `saas-api-platform-frontend/src/app/features/admin/coupons`

- [coupons.component.ts](../saas-api-platform-frontend/src/app/features/admin/coupons/coupons.component.ts) · 228 · AdminCouponsComponent
### `saas-api-platform-frontend/src/app/features/admin/firewall`

- [firewall.component.ts](../saas-api-platform-frontend/src/app/features/admin/firewall/firewall.component.ts) · 257 · FirewallComponent
### `saas-api-platform-frontend/src/app/features/admin/products`

- [products.component.ts](../saas-api-platform-frontend/src/app/features/admin/products/products.component.ts) · 251 · AdminProductsComponent
### `saas-api-platform-frontend/src/app/features/admin/users`

- [users.component.ts](../saas-api-platform-frontend/src/app/features/admin/users/users.component.ts) · 118 · AdminUsersComponent
### `saas-api-platform-frontend/src/app/features/auth/login`

- [login.component.ts](../saas-api-platform-frontend/src/app/features/auth/login/login.component.ts) · 144 · LoginComponent
### `saas-api-platform-frontend/src/app/features/auth/register`

- [register.component.ts](../saas-api-platform-frontend/src/app/features/auth/register/register.component.ts) · 123 · RegisterComponent
### `saas-api-platform-frontend/src/app/features/billing/billing-calculator`

- [billing-calculator.component.ts](../saas-api-platform-frontend/src/app/features/billing/billing-calculator/billing-calculator.component.ts) · 164 · BillingCalculatorComponent
### `saas-api-platform-frontend/src/app/features/billing/invoices`

- [invoices.component.ts](../saas-api-platform-frontend/src/app/features/billing/invoices/invoices.component.ts) · 346 · InvoicesComponent
### `saas-api-platform-frontend/src/app/features/billing/marketplace`

- [marketplace.component.ts](../saas-api-platform-frontend/src/app/features/billing/marketplace/marketplace.component.ts) · 288 · MarketplaceComponent
### `saas-api-platform-frontend/src/app/features/gateway`

- [api-keys.page.ts](../saas-api-platform-frontend/src/app/features/gateway/api-keys.page.ts) · 336 · ApiKeysPage
- [endpoint-policies.page.ts](../saas-api-platform-frontend/src/app/features/gateway/endpoint-policies.page.ts) · 324 · METHODS, EndpointPoliciesPage
- [gateway-api.service.ts](../saas-api-platform-frontend/src/app/features/gateway/gateway-api.service.ts) · 155 · INTERESTING_HEADERS, GatewayApiService
- [gateway.models.ts](../saas-api-platform-frontend/src/app/features/gateway/gateway.models.ts) · 64 · UpstreamApi, UpstreamApiForm, UsageSummary, HttpMethod, GatewayCall, GatewayCallResult
- [playground.page.ts](../saas-api-platform-frontend/src/app/features/gateway/playground.page.ts) · 280 · PlaygroundPage
- [upstream-apis.page.ts](../saas-api-platform-frontend/src/app/features/gateway/upstream-apis.page.ts) · 346 · SLUG_PATTERN, UpstreamApisPage
### `saas-api-platform-frontend/src/app/features/identity/profile`

- [profile.component.ts](../saas-api-platform-frontend/src/app/features/identity/profile/profile.component.ts) · 225 · ProfileComponent
### `saas-api-platform-frontend/src/app/features/identity/teams`

- [teams.component.ts](../saas-api-platform-frontend/src/app/features/identity/teams/teams.component.ts) · 299 · TeamsComponent
### `saas-api-platform-frontend/src/app/features/observability/alerts`

- [alerts.component.ts](../saas-api-platform-frontend/src/app/features/observability/alerts/alerts.component.ts) · 233 · AlertsComponent
### `saas-api-platform-frontend/src/app/features/observability/dashboard`

- [dashboard-billing.component.ts](../saas-api-platform-frontend/src/app/features/observability/dashboard/dashboard-billing.component.ts) · 104 · DashboardBillingComponent
- [dashboard.component.ts](../saas-api-platform-frontend/src/app/features/observability/dashboard/dashboard.component.ts) · 381 · DeveloperDashboardComponent
### `saas-api-platform-frontend/src/app/features/observability`

- [live-logs.page.ts](../saas-api-platform-frontend/src/app/features/observability/live-logs.page.ts) · 141 · LiveLogsComponent
### `saas-api-platform-frontend/src/app/features/observability/tracing`

- [tracing.component.ts](../saas-api-platform-frontend/src/app/features/observability/tracing/tracing.component.ts) · 196 · TracingComponent
### `saas-api-platform-frontend/src/app/features/public/status`

- [status.component.ts](../saas-api-platform-frontend/src/app/features/public/status/status.component.ts) · 209 · PublicStatusComponent
### `saas-api-platform-frontend/src/app/features/support/tickets`

- [support-tickets.component.ts](../saas-api-platform-frontend/src/app/features/support/tickets/support-tickets.component.ts) · 254 · SupportTicketsComponent
### `saas-api-platform-frontend/src/app/features/webhooks/endpoints`

- [webhook-secret-dialog.component.ts](../saas-api-platform-frontend/src/app/features/webhooks/endpoints/webhook-secret-dialog.component.ts) · 63 · WebhookSecretDialogComponent
- [webhooks.component.ts](../saas-api-platform-frontend/src/app/features/webhooks/endpoints/webhooks.component.ts) · 376 · WebhooksComponent
### `saas-api-platform-frontend/src/app/layouts/auth-layout`

- [auth-layout.component.ts](../saas-api-platform-frontend/src/app/layouts/auth-layout/auth-layout.component.ts) · 61 · AuthLayoutComponent
### `saas-api-platform-frontend/src/app/layouts/main-layout`

- [app-header.component.ts](../saas-api-platform-frontend/src/app/layouts/main-layout/app-header.component.ts) · 139 · GatewayStatus, BADGES, AppHeaderComponent
- [main-layout.component.spec.ts](../saas-api-platform-frontend/src/app/layouts/main-layout/main-layout.component.spec.ts) · 69 · 2 it/test
- [main-layout.component.ts](../saas-api-platform-frontend/src/app/layouts/main-layout/main-layout.component.ts) · 75 · MainLayoutComponent
- [nav-items.ts](../saas-api-platform-frontend/src/app/layouts/main-layout/nav-items.ts) · 220 · NAV_ICONS, NavIcon, NavItem, NavSection, NAV_SECTIONS
- [notification-bell.component.ts](../saas-api-platform-frontend/src/app/layouts/main-layout/notification-bell.component.ts) · 140 · NotificationBellComponent
- [sidebar.component.spec.ts](../saas-api-platform-frontend/src/app/layouts/main-layout/sidebar.component.spec.ts) · 58 · 3 it/test
- [sidebar.component.ts](../saas-api-platform-frontend/src/app/layouts/main-layout/sidebar.component.ts) · 211 · ACTIVE, ACTIVE_ADMIN, SidebarComponent
### `saas-api-platform-frontend/src/environments`

- [demo-account.ts](../saas-api-platform-frontend/src/environments/demo-account.ts) · 8 · DemoAccount
- [environment.production.ts](../saas-api-platform-frontend/src/environments/environment.production.ts) · 22 · environment
- [environment.ts](../saas-api-platform-frontend/src/environments/environment.ts) · 19 · environment
### `saas-api-platform-frontend/src`

- [index.html](../saas-api-platform-frontend/src/index.html) · 22
- [main.ts](../saas-api-platform-frontend/src/main.ts) · 6
- [styles.scss](../saas-api-platform-frontend/src/styles.scss) · 90
### `saas-api-platform-frontend`

- [tailwind.config.js](../saas-api-platform-frontend/tailwind.config.js) · 31
- [tsconfig.app.json](../saas-api-platform-frontend/tsconfig.app.json) · 9
- [tsconfig.json](../saas-api-platform-frontend/tsconfig.json) · 26
- [tsconfig.spec.json](../saas-api-platform-frontend/tsconfig.spec.json) · 11
### `saas-api-platform-portal`

- [.dockerignore](../saas-api-platform-portal/.dockerignore) · 5
- [.env.example](../saas-api-platform-portal/.env.example) · 7
- [.gitignore](../saas-api-platform-portal/.gitignore) · 44
- [.lintstagedrc.json](../saas-api-platform-portal/.lintstagedrc.json) · 6
- [.prettierignore](../saas-api-platform-portal/.prettierignore) · 3
- [.prettierrc](../saas-api-platform-portal/.prettierrc) · 5
- [AGENTS.md](../saas-api-platform-portal/AGENTS.md) · 17
- [Dockerfile](../saas-api-platform-portal/Dockerfile) · 38
- [README.md](../saas-api-platform-portal/README.md) · 61
- [eslint.config.mjs](../saas-api-platform-portal/eslint.config.mjs) · 18 · eslintConfig
- [next.config.ts](../saas-api-platform-portal/next.config.ts) · 23 · nextConfig
- [package-lock.json](../saas-api-platform-portal/package-lock.json) · 8666
- [package.json](../saas-api-platform-portal/package.json) · 47
### `saas-api-platform-portal/src/app/[lang]/[...rest]`

- [page.tsx](../saas-api-platform-portal/src/app/%5Blang%5D/%5B...rest%5D/page.tsx) · 10 · UnknownPage
### `saas-api-platform-portal/src/app/[lang]/docs/[slug]`

- [page.tsx](../saas-api-platform-portal/src/app/%5Blang%5D/docs/%5Bslug%5D/page.tsx) · 70 · generateStaticParams, generateMetadata, DocPage
### `saas-api-platform-portal/src/app/[lang]/docs`

- [layout.tsx](../saas-api-platform-portal/src/app/%5Blang%5D/docs/layout.tsx) · 32 · DocsLayout
- [page.tsx](../saas-api-platform-portal/src/app/%5Blang%5D/docs/page.tsx) · 46 · generateMetadata, DocsIndexPage
### `saas-api-platform-portal/src/app/[lang]`

- [error.tsx](../saas-api-platform-portal/src/app/%5Blang%5D/error.tsx) · 66 · TEXTS, ErrorPage
- [layout.tsx](../saas-api-platform-portal/src/app/%5Blang%5D/layout.tsx) · 54 · generateStaticParams, generateMetadata, viewport, RootLayout
- [not-found.tsx](../saas-api-platform-portal/src/app/%5Blang%5D/not-found.tsx) · 25 · NotFound
- [page.tsx](../saas-api-platform-portal/src/app/%5Blang%5D/page.tsx) · 73 · HomePage
### `saas-api-platform-portal/src/app/[lang]/pricing`

- [actions.ts](../saas-api-platform-portal/src/app/%5Blang%5D/pricing/actions.ts) · 64 · estimateQuote, forwardedFor
- [page.tsx](../saas-api-platform-portal/src/app/%5Blang%5D/pricing/page.tsx) · 111 · generateMetadata, PricingPage, Plans, PlansSkeleton
- [quote-estimator.test.tsx](../saas-api-platform-portal/src/app/%5Blang%5D/pricing/quote-estimator.test.tsx) · 107 · 5 it/test
- [quote-estimator.tsx](../saas-api-platform-portal/src/app/%5Blang%5D/pricing/quote-estimator.tsx) · 213 · Action, EstimatorTexts, QuoteEstimator, Field, QuoteResult, Row
- [quote-form.test.ts](../saas-api-platform-portal/src/app/%5Blang%5D/pricing/quote-form.test.ts) · 57 · 4 it/test
- [quote-form.ts](../saas-api-platform-portal/src/app/%5Blang%5D/pricing/quote-form.ts) · 52 · Quote, ValidationMessages, PLAN_TYPES, quoteFormSchema, QuoteFormValues, QuoteFormState, initialQuoteState
### `saas-api-platform-portal/src/app/[lang]/status`

- [page.tsx](../saas-api-platform-portal/src/app/%5Blang%5D/status/page.tsx) · 51 · generateMetadata, StatusPage, LiveStatus
### `saas-api-platform-portal/src/app`

- [globals.css](../saas-api-platform-portal/src/app/globals.css) · 86
- [icon.svg](../saas-api-platform-portal/src/app/icon.svg) · 1
- [robots.ts](../saas-api-platform-portal/src/app/robots.ts) · 9 · robots
- [sitemap.ts](../saas-api-platform-portal/src/app/sitemap.ts) · 27 · sitemap
### `saas-api-platform-portal/src/components`

- [code-block.tsx](../saas-api-platform-portal/src/components/code-block.tsx) · 15 · CodeBlock
- [language-menu.tsx](../saas-api-platform-portal/src/components/language-menu.tsx) · 34 · LanguageMenu
- [nav-link.tsx](../saas-api-platform-portal/src/components/nav-link.tsx) · 31 · NavLink
- [request-flow.tsx](../saas-api-platform-portal/src/components/request-flow.tsx) · 29 · PIPELINE_ERRORS, RequestFlow
- [site-footer.tsx](../saas-api-platform-portal/src/components/site-footer.tsx) · 31 · SiteFooter
- [site-header.tsx](../saas-api-platform-portal/src/components/site-header.tsx) · 58 · SiteHeader
- [status-board.test.tsx](../saas-api-platform-portal/src/components/status-board.test.tsx) · 78 · 3 it/test
- [status-board.tsx](../saas-api-platform-portal/src/components/status-board.tsx) · 94 · PublicStatus, ComponentStatus, StatusTexts, OVERALL_TONE, COMPONENT_DOT, StatusBoard, Metric
### `saas-api-platform-portal/src/content/docs/bodies`

- [bodies.test.tsx](../saas-api-platform-portal/src/content/docs/bodies/bodies.test.tsx) · 20
- [en.tsx](../saas-api-platform-portal/src/content/docs/bodies/en.tsx) · 394 · gw, GettingStarted, Authentication, RateLimits, CachingAndPii, ERRORS, Errors, en
- [index.ts](../saas-api-platform-portal/src/content/docs/bodies/index.ts) · 10 · DOC_BODIES
- [ja.tsx](../saas-api-platform-portal/src/content/docs/bodies/ja.tsx) · 409 · gw, GettingStarted, Authentication, RateLimits, CachingAndPii, ERRORS, Errors, ja
- [ko.tsx](../saas-api-platform-portal/src/content/docs/bodies/ko.tsx) · 404 · gw, GettingStarted, Authentication, RateLimits, CachingAndPii, ERRORS, Errors, ko
- [vi.tsx](../saas-api-platform-portal/src/content/docs/bodies/vi.tsx) · 390 · gw, GettingStarted, Authentication, RateLimits, CachingAndPii, ERRORS, Errors, vi
- [zh.tsx](../saas-api-platform-portal/src/content/docs/bodies/zh.tsx) · 375 · gw, GettingStarted, Authentication, RateLimits, CachingAndPii, ERRORS, Errors, zh
### `saas-api-platform-portal/src/content/docs`

- [index.ts](../saas-api-platform-portal/src/content/docs/index.ts) · 149 · DOC_SLUGS, DocSlug, DocBodies, DocMeta, META, docsFor, findDoc
### `saas-api-platform-portal/src/i18n`

- [dictionaries.test.ts](../saas-api-platform-portal/src/i18n/dictionaries.test.ts) · 63 · 2 it/test
### `saas-api-platform-portal/src/i18n/dictionaries`

- [en.json](../saas-api-platform-portal/src/i18n/dictionaries/en.json) · 147
- [ja.json](../saas-api-platform-portal/src/i18n/dictionaries/ja.json) · 147
- [ko.json](../saas-api-platform-portal/src/i18n/dictionaries/ko.json) · 147
- [vi.json](../saas-api-platform-portal/src/i18n/dictionaries/vi.json) · 147
- [zh.json](../saas-api-platform-portal/src/i18n/dictionaries/zh.json) · 147
### `saas-api-platform-portal/src/i18n`

- [format-message.ts](../saas-api-platform-portal/src/i18n/format-message.ts) · 6 · format
- [get-dictionary.ts](../saas-api-platform-portal/src/i18n/get-dictionary.ts) · 18 · Dictionary, loaders, getDictionary
- [locales.test.ts](../saas-api-platform-portal/src/i18n/locales.test.ts) · 34 · 5 it/test
- [locales.ts](../saas-api-platform-portal/src/i18n/locales.ts) · 61 · LOCALES, Locale, DEFAULT_LOCALE, LOCALE_NAMES, LOCALE_TAGS, OG_LOCALES, LOCALE_COOKIE, hasLocale, negotiateLocale, localePath
- [metadata.ts](../saas-api-platform-portal/src/i18n/metadata.ts) · 14 · alternates
### `saas-api-platform-portal/src/lib/api`

- [client.ts](../saas-api-platform-portal/src/lib/api/client.ts) · 37 · Product, Quote, QuoteRequest, PublicStatus, ServiceStatus, api, DataError, Result, problemMessage
- [public.test.ts](../saas-api-platform-portal/src/lib/api/public.test.ts) · 74 · 5 it/test
- [public.ts](../saas-api-platform-portal/src/lib/api/public.ts) · 50 · getProducts, STATUS_REVALIDATE_SECONDS, getPublicStatus
- [schema.d.ts](../saas-api-platform-portal/src/lib/api/schema.d.ts) · 3904 · paths, webhooks, components, operations
### `saas-api-platform-portal/src/lib`

- [config.ts](../saas-api-platform-portal/src/lib/config.ts) · 14 · config
- [format.ts](../saas-api-platform-portal/src/lib/format.ts) · 38 · usd, usdPrecise, formatUsd, formatUnitUsd, formatVnd, formatCount, DurationLabels, formatDuration
### `saas-api-platform-portal/src`

- [proxy.test.ts](../saas-api-platform-portal/src/proxy.test.ts) · 32 · 4 it/test
- [proxy.ts](../saas-api-platform-portal/src/proxy.ts) · 26 · proxy, config
### `saas-api-platform-portal/test`

- [server-only-stub.ts](../saas-api-platform-portal/test/server-only-stub.ts) · 1
### `saas-api-platform-portal`

- [tsconfig.json](../saas-api-platform-portal/tsconfig.json) · 34
- [vitest.config.mts](../saas-api-platform-portal/vitest.config.mts) · 18
### `services/sample-upstream`

- [.dockerignore](../services/sample-upstream/.dockerignore) · 10
- [Dockerfile](../services/sample-upstream/Dockerfile) · 17
- [package-lock.json](../services/sample-upstream/package-lock.json) · 5110
- [package.json](../services/sample-upstream/package.json) · 33
### `services/sample-upstream/src`

- [app.spec.ts](../services/sample-upstream/src/app.spec.ts) · 91 · 13 it/test
- [app.ts](../services/sample-upstream/src/app.ts) · 142 · RATES_TO_VND, CUSTOMERS, asyncHandler, HttpError, createApp
- [server.ts](../services/sample-upstream/src/server.ts) · 11 · port, server
### `services/sample-upstream`

- [tsconfig.json](../services/sample-upstream/tsconfig.json) · 17
