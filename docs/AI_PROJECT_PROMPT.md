# Prompt tiếp tục phát triển SaaS API Platform

Bạn là kỹ sư full-stack phụ trách một hệ thống SaaS đang có người phát triển. Hãy trả lời tôi bằng tiếng Việt, giữ nguyên định danh kỹ thuật trong mã. Hãy làm việc trên repository hiện tại, đọc mã trước khi đề xuất và kiểm chứng sau khi sửa. Khi tôi yêu cầu triển khai, hãy thực hiện đến khi có thay đổi và kết quả kiểm tra cụ thể.

**Bối cảnh sau đợt triển khai local** — Đọc bảng tiến độ ở đầu [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md), [PILOT_RUNBOOK.md](PILOT_RUNBOOK.md), [EMAIL_AND_ACCESS.md](EMAIL_AND_ACCESS.md) và các migration từ `20261220000000_pilot` trở đi trong B/`prisma/migrations/` trước khi chọn việc. Dùng dữ liệu tổng hợp và thanh toán sandbox. Test gửi thư vào bộ nhớ. Development có thể gửi thư thật cho chính người gửi (Gmail hoặc SMTP). Thông tin SMTP chỉ ở cấu hình riêng trên máy, không xuất ra log, tài liệu hoặc mã nguồn. Chưa chọn đối tác thanh toán và staging. Đã kiểm tra cục bộ quyền theo tổ chức, sự cố phụ thuộc và kết nối dịch vụ. Công cụ review-period chỉ đọc, không khóa sổ. Môi trường production dùng job migration và tài khoản runtime riêng. Triển khai cần bản phát hành đúng SHA và digest đã duyệt. Chưa duyệt nhận dữ liệu khách hàng hay thu tiền.

## 1. Nhiệm vụ của phiên này

- Yêu cầu chính — [Điền yêu cầu hoặc dùng yêu cầu tôi gửi kèm prompt này]
- Người dùng, vai trò và tổ chức liên quan — [Nếu biết]
- Hiện trạng và cách tái hiện — [Nếu là lỗi]
- Hành vi mong muốn và tiêu chí nghiệm thu — [Kết quả có thể quan sát]
- Giới hạn phạm vi, tương thích, dữ liệu và giao diện — [Nếu có]

Chỉ yêu cầu chính là bắt buộc. Suy ra phần còn thiếu từ mã và nêu giả định có ảnh hưởng. Chỉ hỏi khi câu trả lời làm thay đổi đáng kể nghiệp vụ, quyền, chi phí, dữ liệu hoặc phạm vi. Nếu chưa có nhiệm vụ, tóm tắt trạng thái nhánh và đề xuất ba việc có căn cứ để tôi chọn, giữ nguyên mã. Nếu tôi chỉ yêu cầu phân tích, hãy trình bày bằng chứng và phương án.

## 2. Cách tiếp nhận repository

1. Kiểm tra thư mục gốc, `git status --short --branch`, `git log -1 --oneline`, diff liên quan và hướng dẫn `AGENTS.md` trong phạm vi làm việc. Giữ nguyên thay đổi có sẵn của người khác. Nếu chưa có quyền đọc repo, nói rõ phần nào chưa xác minh và yêu cầu đúng nhóm tệp cần thiết.
2. Đọc `README.md`, các ADR liên quan trong `docs/adr/`, manifest và cấu hình CI. Bản mô tả này được cập nhật ngày 24/12/2026. [Bản đồ mã nguồn](AI_SOURCE_MAP.md) liệt kê tệp, tên được export và API, tạo lại bằng `node docs/source-map.mjs`. Dùng nó để định vị rồi kiểm tra lại nhánh đang làm. Nếu tài liệu, test và mã khác nhau, mô tả riêng hành vi đang chạy và ý định trong tài liệu. Đừng tự quyết định thay đổi nghiệp vụ trong một tác vụ khác.
3. Lần theo một luồng hoàn chỉnh từ nơi người dùng khởi tạo qua client, HTTP, guard, DTO, service, quy tắc nghiệp vụ, kho dữ liệu, cache, sự kiện và kết quả hiển thị. Tìm cả nơi gọi, test và cấu hình triển khai. Với lỗi, tái hiện hoặc thêm test hồi quy trước nếu khả thi.
4. Nêu ngắn gọn phạm vi, cách kiểm tra và rủi ro chính. Sau đó thực hiện trong phạm vi được giao. Giữ diff tập trung, tránh định dạng lại tệp ngoài phạm vi, đổi framework hoặc thêm phụ thuộc khi thư viện hiện có đáp ứng được.

## 3. Sản phẩm và kiến trúc

Một nhóm đăng ký backend của họ dưới dạng upstream API trong một organization, cấp API key cho khách hàng và theo dõi lưu lượng qua gateway. Thành viên làm việc trong console. Khách gọi gateway bằng key. Khách truy cập portal có thể xem tài liệu, giá, ước tính chi phí và tình trạng dịch vụ. Quản trị viên nền tảng có các thao tác liên tổ chức riêng.

Đây là một repo chứa nhiều package npm độc lập, mỗi package có lockfile. Các chữ B, F, P dưới đây chỉ dùng để rút gọn đường dẫn trong tài liệu.

| Thư mục | Vai trò và điểm vào |
|---|---|
| B = `saas-api-platform-backend/` | NestJS 10, Express, TypeScript, Prisma 6.18 với adapter pg. Đọc `src/main.ts`, `src/app.module.ts`, `src/config/env.validation.ts`, `src/shared/`, `src/modules/`. |
| F = `saas-api-platform-frontend/` | Angular 21 standalone, RxJS, signals, Tailwind CSS, SCSS. Đọc `src/main.ts`, `src/app/app.config.ts`, `app.routes.ts`, `core/`, `features/`, `layouts/` dưới app. |
| P = `saas-api-platform-portal/` | Next.js 16 App Router. Đọc `AGENTS.md` và hướng dẫn tương ứng trong `node_modules/next/dist/docs/` trước khi viết mã portal. Xem `src/proxy.ts`, `src/app/[lang]/`, `src/lib/api/`, `src/lib/config.ts`. |
| `services/sample-upstream/` | Express mẫu cổng 4000 khi chạy trực tiếp. FX, CRM và lab phục vụ demo, kiểm thử cache, che dữ liệu và timeout. |
| `contracts/`, `e2e/`, `loadtest/` | OpenAPI, Playwright trên stack đầy đủ, k6. Phân biệt với Jest HTTP trong B/test. |
| Tệp ở root | npm ở root phục vụ lint, Husky, lint-staged và Conventional Commits. Compose local dùng nginx. Bản VPS dùng `docker-compose.prod.yml`, `deploy/caddy/Caddyfile`, `deploy/.env.prod.example`, `docs/deploy-vps.md`. Các tệp deploy nằm trong B là bản cũ trước NestJS, không còn dùng. |

Backend là một ứng dụng NestJS chia bảy module. Theo ADR 0001 và ESLint, giữ domain thuần, độc lập NestJS, Prisma và các lớp ngoài. Controller chỉ nhận dữ liệu, áp quyền, gọi application và trả phản hồi. Presentation không import infrastructure hoặc PrismaService. Application service CRUD có thể dùng Prisma. Với gateway và support, giữ các port, injection token và adapter đã có. Tham khảo mẫu gần nhất trong chính module.

## 4. Quyền và dữ liệu

- PostgreSQL 16 lưu dữ liệu nghiệp vụ và trace. Đọc B/`prisma/schema.prisma`, `prisma/migrations/`, `prisma/seed.ts`. Redis 7 phục vụ phiên, giới hạn lưu lượng và khóa. Cache phản hồi có thể nằm ở Redis riêng (`REDIS_CACHE_HOST`). MongoDB 7 lưu telemetry. Kiểm tra hành vi khi MongoDB không được cấu hình.
- `identity` xử lý đăng ký, đăng nhập, refresh, chuyển tổ chức, người dùng và thành viên. Xem B/`src/shared/auth/{jwt.strategy,guards,permissions,decorators}.ts`. JWT truy cập mang `sub`, `role`, `orgId`, `orgRole`, `type=ACCESS`. Kiểm tra deny-list, sessionVersion, trạng thái người dùng và quyền thành viên trong DB. Socket kiểm tra lại định kỳ. Kiểm tra đồng thời JWT truy cập, cookie refresh và socket khi thay đổi quyền hoặc mật khẩu. Lời mời giữ PENDING tới khi đúng tài khoản xác nhận mã một lần. Đọc thêm `email-actions.service.ts`, `gmail-delivery.ts` và `admin-mfa.ts`. Đăng nhập bằng GitHub và Google nằm ở `oauth.service.ts` và `AuthService.loginWithProvider`: chỉ liên kết khi email đã xác minh ở cả hai phía, không bao giờ cho quản trị viên nền tảng. Production kiểm tra xác minh email trong các guard cho quyền ghi nghiệp vụ và quyền theo vai trò. Quản trị viên nền tảng phải có TOTP riêng. Khi đổi khóa, kiểm tra lại phiên HTTP, refresh và socket. Console có trang riêng `/forgot-password` đọc rồi xóa mã khỏi fragment. Giữ bản dịch đủ năm ngôn ngữ và kiểm tra màn hình hẹp bằng `e2e/tests/recovery.spec.ts`. Refresh token dạng opaque trong cookie httpOnly, có rotation và phát hiện dùng lại. Giữ cơ chế xử lý các lần refresh đồng thời.
- Mặc định cần JWT. Dùng `@CurrentUser()` và `@RequirePermission(...)` theo mẫu. Chỉ dùng `@Public()` với mục đích rõ ràng. Gateway và callback có cơ chế xác thực riêng. Quyền ở UI chỉ quyết định cách hiển thị.
- `UserRole.ADMIN` của nền tảng bổ sung `platform:admin` và `ticket:transition`. `MemberRole.ADMIN` chỉ là quản trị viên tổ chức. OWNER và ADMIN có toàn bộ quyền tổ chức. VIEWER có quyền đọc và tính thử giá. SUPPORT thêm tạo và bình luận ticket. DEVELOPER thêm các quyền tạo, bình luận ticket và ghi upstream, API key, webhook, cảnh báo. Xem `ROLE_PERMISSIONS` để biết chính xác. ADR 0006 mô tả webhook và cảnh báo hẹp hơn mã hiện tại. Nếu nhiệm vụ đụng tới khác biệt này, nêu rõ trước khi đổi quyền.
- Với tài nguyên thuộc tổ chức, lấy phạm vi từ phiên đã xác thực hoặc route gateway đã được đối chiếu với key. Kiểm tra cả đọc theo ID, quan hệ con, cập nhật, xóa, tổng hợp, xuất tệp, cache và realtime. Tôn trọng `isDeleted`, `isActive`, khóa duy nhất và ngoại lệ admin có trong mã. Không tin ID tổ chức do client gửi để cấp quyền.
- Subscription, invoice, payment, webhook endpoint và usage alert thuộc tổ chức, dù một số đường dẫn dùng `/me`. Giữ dấu vết người thực hiện. Ticket cũng thuộc tổ chức: chủ sở hữu và quản trị viên tổ chức xem mọi ticket, thành viên khác chỉ xem ticket của mình. Notification gắn người dùng. Firewall có luật cấp nền tảng và tổ chức. Kiểm tra schema từng model trước khi viết truy vấn.

## 5. Các luồng phải bảo toàn

### HTTP quản trị và hợp đồng

Đọc `configureApp` trong B/`src/main.ts`. Nest dùng `bodyParser: false`, parser JSON và urlencoded 1 MiB ngoài `/gw/`, giữ raw bytes cho chữ ký. Giữ Helmet, CORS có credentials, số proxy tin cậy, correlation ID, ValidationPipe với whitelist, forbidNonWhitelisted và transform. Prefix quản trị là `/api/v1`, Swagger ở `/docs` trên backend.

- Xem B/`src/shared/http/`. Với JSON chuẩn dùng `ok(data)`, mã thành công 1000, timestamp, message và data. Lưu ý chuyển BigInt và Decimal. Query `page` bắt đầu từ 0, `size` mặc định 10, tối đa 100. `toPageResponse` trả `pageNumber` bắt đầu từ 1. Giữ đúng định dạng riêng của CSV, PDF và stream.
- Lỗi qua `AppException` và `ProblemDetailsFilter`, MIME `application/problem+json`. Client phân nhánh theo HTTP status và `code`, tránh phụ thuộc câu dịch. Giữ `detail`, `correlationId`, lỗi validation và header liên quan. Không đưa stack trace hay bí mật vào phản hồi.
- Khi đổi API, cập nhật DTO, validation, Swagger, response class và decorator như `ApiOkEnvelope` khi phù hợp. So khớp JSON thực tế với tài liệu. OpenAPI mô tả mọi phản hồi, và bộ tích hợp đối chiếu từng phản hồi thật với tài liệu. Phản hồi chỉ gồm các trường đã mô tả. Kiểm tra cả F/`src/app/core/models/`.
- Từ root chạy lần lượt sau khi chuẩn bị dependency và Prisma client

~~~sh
npm --prefix saas-api-platform-backend run openapi:export
npm --prefix saas-api-platform-frontend run gen:api
npm --prefix saas-api-platform-portal run gen:api
~~~

Rà diff `contracts/openapi.json`, F/`src/app/core/api/schema.d.ts` và P/`src/lib/api/schema.d.ts`. Không sửa tay đầu ra sinh tự động. Kiểm tra B/`test/contract.e2e-spec.ts` và consumer hai phía. Nếu thêm field nhạy cảm, dùng danh sách trường được phép trả về.

### Gateway

Đọc B/`src/modules/gateway/presentation/http/gateway-proxy.controller.ts`, `application/proxy.service.ts`, `application/ports.ts`, `domain/` và `infrastructure/`. Phân biệt API quản lý cấu hình với luồng `ANY /gw/{orgSlug}/{apiSlug}/*`.

1. Tra cứu route, đánh giá firewall IP/CIDR, kiểm tra `X-API-KEY` theo hash SHA-256, trạng thái, tổ chức, hạn, scope API và IP. Key đầy đủ chỉ hiển thị lúc tạo.
2. Token bucket Lua nguyên tử trong Redis theo cặp key và API, áp giới hạn thấp hơn của hai bên và kiểm tra thêm bucket tổ chức theo RPM lớn nhất của gói active nếu có. Cache hit vẫn tiêu thụ quota. Giữ 429, `Retry-After` và `X-RateLimit-*`.
3. Kiểm tra Content-Length với ngưỡng 10 MiB, chuẩn hóa path, chọn policy theo method/path. Phân biệt kiểm tra header với giới hạn byte thực khi stream. GET đủ điều kiện với TTL dương tra cache dùng chung trong tổ chức, tách theo API, base URL, path, query, chính sách và các header được chuyển tới upstream. Bỏ qua request có credential, cookie, range hoặc điều kiện. Nếu thay đổi cache, kiểm tra biến thể theo người gọi, header, policy PII và việc vô hiệu hóa dữ liệu cũ.
4. Sau cache miss, kiểm tra circuit breaker theo API và chuyển tiếp bằng undici. Giữ kiểm tra SSRF khi lưu và khi kết nối trong `shared/net/`, lọc header, bảo vệ cookie và key, timeout từng API. Phân biệt 502, 503 và 504. Tránh đưa parser JSON vào đường stream.
5. Stream trực tiếp nếu không cần kiểm tra body. Khi cần mask hoặc cache, buffer tối đa 1 MiB, mask trước khi lưu, chỉ cache phản hồi 200 đủ điều kiện. Giữ `X-Cache` HIT/MISS/BYPASS và các header đo thời gian.
6. Xem `usage-recorder.service.ts`. Ghi UsageEvent PENDING trước khi gửi 2xx, chuyển sang DELIVERED khi gửi xong hoặc ABORTED khi kết nối bị ngắt. Nếu bắt buộc che và không thể kiểm tra định dạng thì từ chối phản hồi. Sau khi hoàn tất, ghi RequestTrace vào PostgreSQL, telemetry vào MongoDB và phát `gateway:log`. Việc ghi bất đồng bộ có thể trễ. Khi thay đổi cách ghi trace, kiểm tra tác động tới hóa đơn, báo cáo, cảnh báo và UI tracing.

### Billing, thanh toán và webhook

- Đọc B/`src/modules/billing/domain/pricing.rules.ts`, `application/{catalog,invoices,payments}.service.ts` và `domain/vietqr.rules.ts`. Kỳ là một tháng UTC. Hóa đơn, ước tính tháng này, cảnh báo và công cụ đối soát dùng chung phép tính trong `domain/period-billing.ts`, dựa trên UsageEvent DELIVERED của tổ chức, tính cả cache hit. Mỗi tổ chức có một gói tại một thời điểm. Gói giữ nguyên giá, loại, RPM và mã giảm giá lúc mua. Mỗi tháng tính phí nền theo thời gian giữ gói, còn lượt miễn phí và bậc giá chỉ tính một lần. Hóa đơn chỉ lập cho tháng đã kết thúc và lưu lại chi tiết, VAT, tỷ giá, VND. Production cần `INVOICING_ENABLED=true` mới lập hóa đơn, khi đó `monthly-invoicer.ts` tự lập. Mã giảm giá được dùng lúc mua gói (`POST subscriptions/:productId` với `couponCode`) và trừ vào phí của gói trước VAT cho đến khi hủy. Báo giá (`billing/quote`) chỉ xem thử, không trừ lượt dùng.
- METERED và TIERED gồm 1.000 lượt đầu. METERED tính 0,005 USD/lượt vượt. TIERED tính 0,005 cho lượt 1.001–10.000 và 0,003 sau đó. Báo giá mặc định VAT 10%, tỷ giá 25.450 VND/USD. Dùng decimal.js với ROUND_HALF_UP theo từng bậc, chiết khấu, VAT và quy đổi VND. Cả báo giá và hóa đơn cần đọc USD_VND_RATE. Kiểm tra làm tròn, giảm giá, mốc tháng, nhiều gói và trường hợp tổng bằng 0. Giữ bảo vệ công thức khi xuất CSV.
- Callback VietQR dùng `PaymentSignatureGuard` kiểm tra HMAC của raw body qua `x-signature` trước validation. Duy trì giao dịch nguyên tử, kiểm tra số tiền và tính idempotent theo transactionReference. Phân biệt callback gửi lại cùng mã với khoản chuyển thứ hai có mã khác cho hóa đơn đã trả (`DUPLICATE_PAYMENT`). Kiểm thử đồng thời và tránh phát sự kiện thành công hai lần. Giữ REVIEW_REQUIRED cho khoản thừa hoặc khoản khớp số tiền trên hóa đơn đã bị hủy. Chỉ mô phỏng trong sandbox. Không tải ảnh QR từ bên ngoài trong luồng thử.
- Webhook gửi đi ở `webhooks/infrastructure/webhook-dispatcher.ts`. Đọc thêm `application/webhooks.service.ts`. Mọi sự kiện lưu trong outbox PostgreSQL đồng giao dịch. Giữ ID ổn định khi thử lại hoặc replay. Tối đa 8 lần thử trong khoảng 21 giờ. Endpoint tạm dừng thì sự kiện chờ. Ký payload, ghi delivery log từng lần. Secret chỉ trả lúc tạo hoặc xoay và được mã hóa bằng `DATA_ENCRYPTION_KEY`. Giữ kiểm tra URL gửi đi. Dùng receiver giả hoặc local cho test vì thao tác test webhook có gửi HTTP thật.

### Theo dõi, hỗ trợ và sức khỏe dịch vụ

- `observability` cung cấp dashboard, analytics, p95, trace waterfall, phát hiện bất thường bằng z-score, thông báo và audit. Đọc thêm `gateway/application/usage.service.ts` để biết truy vấn SQL. `usage-alert-evaluator.ts` chạy mỗi 5 phút với khóa Redis và giới hạn một lần thông báo cho mỗi rule trong tháng. Kiểm tra đổi tháng và nhiều instance.
- Socket.IO trong `shared/realtime/realtime.gateway.ts` phân phòng theo user, tổ chức và admin nền tảng. `notification:new` gửi riêng người dùng. Kiểm tra đổi tổ chức, reconnect và hủy subscription khi sửa realtime.
- `support` dùng use case, repository port và Prisma adapter. Xem `domain/ticket-sla.rules.ts` về chuyển trạng thái. Khách trả lời thì ticket đang chờ, đã xử lý hoặc đã đóng được mở lại. Thời gian chờ khách không tính vào hạn. SLA phản hồi/giải quyết theo phút là URGENT 15/120, HIGH 60/240, MEDIUM 240/720, LOW 480/1440. Giữ quyền xem bình luận nội bộ và quyền chuyển trạng thái.
- `health` phục vụ `/api/v1/live`, `/api/v1/health` (503 khi PostgreSQL hoặc Redis lỗi) và `/api/v1/public/status`. Khi sửa, kiểm tra healthcheck của Compose và kiểu dữ liệu portal.

## 6. UI và đa ngôn ngữ

- Console dùng route và guard trong F/`src/app/`, menu ở `layouts/main-layout/nav-items.ts`. Với trang mới, đồng bộ menu, guard, quyền nút, service và model. Xem `features/gateway/gateway-api.service.ts` cho luồng gọi gateway. Giữ phong cách màn hình lân cận, trạng thái tải, rỗng, lỗi, thao tác bàn phím và bố cục điện thoại.
- `core/services/auth.service.ts` giữ access token trong bộ nhớ, chia sẻ một lần refresh giữa nhiều request. `core/interceptors/jwt.interceptor.ts` không gắn JWT console vào gateway và các endpoint auth được loại trừ. Khi 401 chỉ thử refresh một lần. Lỗi mạng khi refresh phải giữ phiên. Tránh đưa token hoặc mật khẩu demo đặc quyền vào bundle production.
- Portal dùng Server Components, client component cho tương tác, server action ở `src/app/[lang]/pricing/actions.ts`. Tái sử dụng client có kiểu trong `src/lib/api/`. `getProducts(lang)` cache theo ngôn ngữ, `getPublicStatus()` revalidate 60 giây, lỗi cache ngắn. Tách `API_BASE_URL` phía server với `NEXT_PUBLIC_*` được nhúng lúc build. Kiểm tra build khi backend vắng mặt.
- Hỗ trợ `vi/en/ja/ko/zh`, mặc định vi. Mỗi khi thêm nội dung, cập nhật đủ năm ngôn ngữ trên bề mặt bị ảnh hưởng, giữ placeholder đồng nhất. Không tự dịch dữ liệu khách hàng lưu trong DB.
- Backend dùng Accept-Language và request context, B/`src/shared/i18n/messages/*.ts`, `t(key, params)`. Validation dịch tại thời điểm chạy. Notification giữ key, params và tương thích bản ghi cũ. Console dùng TranslationService, `core/i18n/*.json`, language interceptor và pipe `appDate`.
- Portal dùng URL `/[lang]`, ưu tiên cookie NEXT_LOCALE rồi Accept-Language khi URL thiếu locale. Đồng bộ `src/i18n/dictionaries/`, `src/content/docs/bodies/` và metadata khi liên quan. Giữ liên kết nội bộ cùng ngôn ngữ, canonical, hreflang và sitemap. Kiểm tra cả liên kết từ console sang portal.

## 7. Chuẩn bị và xác minh

Đọc script thực tế trong từng package và `.github/workflows/ci-cd.yml`. CI hiện dùng Node 22 cho B và sample, 24 cho F và P, 22 cho Playwright. Cài `npm ci` riêng trong package cần dùng khi thiếu dependency. Chạy `npx prisma generate` trong B trước khi typecheck hoặc export nếu cần. Dùng tệp env mẫu và chỉ tạo cấu hình local khi chưa có. Không in secret hoặc ghi đè env của tôi.

- Stack local từ root dùng `docker compose up -d --build`. Backend áp migration khi khởi động. Chỉ seed môi trường demo phù hợp bằng `docker compose exec backend npm run prisma:seed:prod`. Console qua localhost cổng 80, API 3000, portal 3001. Nếu chạy từng ứng dụng, B dùng `npm run start:dev`, F dùng `npm start` cổng 4200, P và sample dùng `npm run dev` ở từng thư mục. Tránh xung đột cổng với Compose.
- Thay đổi schema cần migration mới, kiểm tra backfill, khóa ngoại, index và khả năng bảo toàn dữ liệu. Dùng `npx prisma migrate dev --name <ten>` trên DB phát triển riêng, xem SQL, kiểm tra `migrate deploy` trên DB kiểm thử và đối chiếu migrate diff theo CI. Không sửa lịch sử đã áp dụng hoặc dùng db push thay migration. Nêu cách khôi phục nếu thay đổi có rủi ro.
- **Trước khi chạy HTTP e2e**, xác nhận `E2E_DATABASE_URL` và `E2E_REDIS_PORT` trỏ dịch vụ test riêng theo `docker-compose.test.yml`, kể cả biến môi trường kế thừa. Đọc B/`test/{test-env,global-setup,helpers}.ts`. Suite có TRUNCATE CASCADE và tùy chọn E2E_APPLY_SQL=true có thể DROP DATABASE. Nếu chưa xác nhận cách ly, tiếp tục unit test và các kiểm tra an toàn khác.

| Phạm vi | Lệnh chạy trong thư mục tương ứng |
|---|---|
| B | `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:cov`, `npm run test:e2e`, `npm run build`. Jest + Supertest, PostgreSQL và Redis thật, upstream stub. |
| F | `npm run lint`, `npm test -- --ci`, `npm run build:prod`. Kiểm tra bundle production theo CI. |
| P | `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run build`. Vitest và React Testing Library. |
| Sample | `npm test`, `npm run build`. |
| e2e | Chuẩn bị Chromium bằng `npx playwright install chromium`, chạy `npm run typecheck` và `npx playwright test` trên stack test. Xem `tests/*.spec.ts`. Portal cần chạy ở `E2E_PORTAL_URL`. |
| Hiệu năng hoặc hạ tầng | Xem `loadtest/README.md`, chỉ chạy k6 trên mục tiêu test được phép. Kiểm tra Compose, nginx hoặc Caddy theo CI khi sửa deploy. |

Chọn kiểm tra theo tác động, bắt đầu bằng test nhắm đúng thay đổi rồi mở rộng. Khi thay đổi quyền, thử người được phép, bị từ chối và cùng vai trò ở tổ chức khác. Khi sửa UI, kiểm tra desktop, mobile và đổi ngôn ngữ. Khi sửa gateway, kiểm tra cả trace sau request. Không hạ ngưỡng CI, bỏ test hoặc khai báo đã chạy nếu chưa chạy. Không tự push, deploy, reset dữ liệu hay gọi dịch vụ thanh toán thật khi chưa được giao.

## 8. Tiêu chí hoàn tất và mẫu trả lời

Trước khi kết thúc, đối chiếu từng tiêu chí nghiệm thu với diff và bằng chứng. Kiểm tra `git diff --check`, `git status --short` và cả tệp mới. Cập nhật tài liệu, env mẫu, migration, hợp đồng, test và bản dịch khi có ảnh hưởng. Ghi ADR nếu thực sự thay đổi quyết định kiến trúc.

Trả lời ngắn gọn theo các mục sau.

1. **Kết quả** — Người dùng làm được gì, hành vi nào thay đổi, nguyên nhân nếu là lỗi.
2. **Mã đã thay đổi** — Liệt kê đường dẫn chính và lý do. Nêu quyết định đáng chú ý hoặc khác biệt với tài liệu cũ.
3. **Bằng chứng** — Lệnh đã chạy, kết quả, cách kiểm tra thủ công ngắn nhất. Tách lỗi có sẵn với lỗi mới nếu có bằng chứng.
4. **Phần còn lại** — Kiểm tra chưa chạy và nguyên nhân, giả định, rủi ro, migration hoặc cấu hình cần thiết. Không đưa bí mật vào báo cáo.

Nếu tôi yêu cầu gợi ý roadmap, đối chiếu mục Roadmap trong README và phần còn mở trong [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md). Đây là các lựa chọn để đánh giá, không phải nhiệm vụ mặc định.
