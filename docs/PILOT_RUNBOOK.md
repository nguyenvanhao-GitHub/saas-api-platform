# Chạy thử và đối soát SaaS API Platform tại máy phát triển

Xem [tiến độ sáu Phase](PRODUCTION_READINESS.md). Quy trình này dùng tài khoản giả, PostgreSQL và Redis riêng, không cần nhà cung cấp email hoặc thanh toán. Giữ `ENABLE_DEPLOY` tắt và không đưa dữ liệu thật vào môi trường này.

### Kiểm tra nhanh bản Docker đang chạy

Mở [đăng ký](http://localhost/register), [đăng nhập](http://localhost/login) và [quên mật khẩu](http://localhost/forgot-password). Cấu hình tài khoản gửi thư không tạo tài khoản người dùng. Xem [email và xác thực](EMAIL_AND_ACCESS.md) trước khi yêu cầu mã thật. Không chạy seed hoặc bộ HTTP E2E trên dữ liệu cần giữ.

Sau khi cập nhật image, chờ backend và portal báo healthy. Nginx tự tìm địa chỉ mới của container sau vài giây, không cần nạp lại. Chỉ khi sửa `nginx/default.conf` mới cần chạy `docker compose up -d --force-recreate nginx`. Kiểm tra `/api/v1/live` và `/api/v1/health` qua cổng 80. Trong thư mục `e2e`, dùng `npx playwright test tests/recovery.spec.ts --workers=1` với địa chỉ mặc định để kiểm tra giao diện, các phản hồi đăng nhập và khôi phục trong các bài này được giả lập.

Compose development khai báo PostgreSQL tại cổng 5433 trên loopback, chuyển tới cổng 5432 trong container. Nếu container cũ vẫn dùng ánh xạ 5433 sang 5433, thay đổi chỉ có hiệu lực khi tạo lại dịch vụ postgres trong lần bảo trì sau. Backend trong Docker luôn dùng `postgres:5432`. Cổng phát triển này tách biệt với cổng kiểm thử bên dưới.

## 1. Chuẩn bị

Dùng PowerShell từ thư mục gốc. Cần Node 22 cho backend, sample và Playwright theo CI, Node 24 cho console và portal. Dùng Docker Compose hoặc PostgreSQL 16 và Redis 7 riêng. Để chạy diễn tập, cần các chương trình PostgreSQL client trên PATH gồm psql, pg_dump, pg_restore và createdb. Console dùng phông chữ đóng gói từ npm, không cần Google Fonts khi build hoặc đăng nhập.

**Dịch vụ kiểm thử có thể mất toàn bộ dữ liệu.** HTTP E2E dùng TRUNCATE giữa các kịch bản. Chế độ `E2E_APPLY_SQL=true` có thể xóa và tạo lại database. Thực hiện trong terminal mới, không dùng biến môi trường production. Xác nhận cổng test chưa thuộc dự án khác trước khi chạy.

~~~powershell
docker compose -f docker-compose.test.yml up -d --wait
$env:E2E_DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:15432/saas_api_platform_test?schema=public'
$env:E2E_REDIS_PORT = '16379'
$env:E2E_APPLY_SQL = 'false'
$env:DATABASE_URL = $env:E2E_DATABASE_URL
$env:REDIS_HOST = '127.0.0.1'
$env:REDIS_PORT = $env:E2E_REDIS_PORT
~~~

Với dịch vụ native, bỏ lệnh Compose và thay cổng, tài khoản, mật khẩu bằng thông tin của cụm thử nghiệm riêng. Dùng đúng tên DB `saas_api_platform_test`, host `127.0.0.1`, không dùng cổng Redis của ứng dụng đang chạy. Chỉ lưu thông tin kết nối trong phiên cục bộ. Không đưa URL chứa mật khẩu vào log hoặc báo cáo. Lần kiểm tra trên Windows dùng cổng 55440 và 16380 cho hai tiến trình tạm.

## 2. Kiểm tra mã và migration

Chạy từng nhóm tuần tự, dừng khi lệnh trả mã khác 0. Khi dùng bản clone mới, cài phụ thuộc từng gói bằng npm ci. Việc cài lại backend xóa hộp thư thử bên trong node_modules.

~~~powershell
Push-Location saas-api-platform-backend
npm.cmd ci
npx.cmd prisma generate
npm.cmd run lint
npm.cmd run format:check
npm.cmd run typecheck
npm.cmd run test:cov -- --runInBand
npm.cmd run test:e2e
npx.cmd prisma migrate status
npx.cmd prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code
npm.cmd run build
npm.cmd run build:seed
Pop-Location
~~~

E2E mặc định chạy migrate deploy. [Migration pilot](../saas-api-platform-backend/prisma/migrations/20261220000000_pilot/migration.sql) thêm bảng hành động email, sổ sử dụng và outbox. [Migration email](../saas-api-platform-backend/prisma/migrations/20261221000000_mail_delivery/migration.sql) thêm trường gửi thư và chỉ mục cho worker. Bốn migration ngày 23/12 sửa cả dữ liệu đang có: `20261223000000_billing_terms_and_history` chốt giá và hạn mức theo từng lần mua gói, `20261223010000_webhook_delivery` đánh dấu sự kiện webhook đã ngừng gửi và xóa sự kiện còn chờ của endpoint đã xóa, `20261223020000_support_ticket_organization` gắn ticket với tổ chức, `20261223030000_organization_status` thêm trạng thái tạm ngưng tổ chức và gỡ cảnh báo của người đã rời đi. Chỉ quay lại được bằng cách phục hồi bản sao lưu. Các trường mới của hóa đơn cũ có thể rỗng. Không tự suy ra số tiền gốc từ tỷ giá hiện tại. Đối chiếu dữ liệu cũ riêng trước khi kết toán. Với DB phát triển cần giữ dữ liệu, tạo bản sao trước, chạy `npx prisma migrate deploy` từ backend trên đúng cụm và kiểm tra trạng thái. Không chạy bộ HTTP E2E trên cụm đó.

~~~powershell
npm.cmd --prefix services/sample-upstream ci
npm.cmd --prefix services/sample-upstream test
npm.cmd --prefix services/sample-upstream run build
npm.cmd --prefix saas-api-platform-frontend ci
npm.cmd --prefix saas-api-platform-frontend run lint
npm.cmd --prefix saas-api-platform-frontend test -- --ci --runInBand
npm.cmd --prefix saas-api-platform-frontend run build:prod
npm.cmd --prefix e2e ci
npm.cmd --prefix e2e run typecheck
Push-Location e2e
npx.cmd playwright install chromium
Pop-Location
~~~

Trong terminal dùng Node 24, kiểm tra portal riêng.

~~~powershell
Push-Location saas-api-platform-portal
npm.cmd ci
npm.cmd run lint
npm.cmd run format:check
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
Pop-Location
~~~

Nếu thay đổi API, chạy ba lệnh sinh hợp đồng trong [prompt phát triển](AI_PROJECT_PROMPT.md) và kiểm tra các tệp sinh ra trước khi build consumer.

## 3. Trình duyệt và sổ sử dụng

Dùng terminal đã thiết lập E2E ở trên. Cần các bản build mới tại bước 2. Nếu đã có Chrome cục bộ, có thể đặt `CHROME_PATH` thành đường dẫn thực thi. Runner tự mở Nest, upstream và portal trên loopback 15420, 15421 và 15423 rồi đóng chúng khi hoàn tất.

~~~powershell
node e2e/local-stack.cjs
node e2e/local-stack.cjs --usage
~~~

Playwright tạo người dùng, API, key, gọi gateway, đọc trace và kiểm tra bảng điều khiển trên desktop và điện thoại. Lệnh thứ hai dùng tổ chức mới, đo 100 HIT, 100 MISS và đối chiếu cùng một lượt làm nóng qua GET `/api/v1/invoices/usage/daily`. Mong đợi 201 DELIVERED, 100 cached và 0 PENDING. Tránh chạy đúng ranh giới tháng UTC. Các phép đo chạy qua loopback, không có proxy, TLS hay MongoDB.

**Quy tắc đối soát** — Một yêu cầu có mã riêng do gateway sinh. Sổ lưu PENDING trước khi gửi phản hồi 2xx. Sự kiện hoàn tất gửi chuyển thành DELIVERED, ngắt giữa chừng chuyển thành ABORTED. Cache hit vẫn dùng RPM và được tính khi hoàn tất. Nếu ghi trạng thái cuối thất bại, sự kiện giữ PENDING tối đa khoảng 20 phút. [Job đối soát](../saas-api-platform-backend/src/modules/gateway/application/usage-reconciler.service.ts) chạy mỗi 5 phút, chuyển lượt PENDING quá 15 phút thành ABORTED, không tính tiền và ghi request ID vào log để điều tra. Báo cáo theo ngày UTC và cảnh báo đọc cùng nguồn. Kiểm tra riêng với trace khi điều tra thời gian hoặc lỗi upstream.

## 4. Hộp thư và thanh toán giả lập

Xem [cấu hình Gmail và TOTP](EMAIL_AND_ACCESS.md). Khi Gmail đã được bật trong development, thư chỉ được gửi đến chính địa chỉ cấu hình và không tạo tệp thư local. Chế độ test luôn dùng hộp thư trong bộ nhớ.

Để kiểm tra thủ công, mở terminal riêng cho Compose phát triển rồi dùng `docker compose up -d --build`. Mở [console](http://localhost). Chỉ dùng tài khoản tự tạo và dữ liệu giả. Không trỏ E2E vào stack phát triển.

1. Khi chưa bật Gmail, backend chạy development và `LOCAL_MAILBOX=true`, yêu cầu xác minh ở hồ sơ hoặc đặt lại mật khẩu từ trang đăng nhập. Thư là tệp JSON trong `saas-api-platform-backend/node_modules/.local-mail` khi chạy native hoặc `/app/node_modules/.local-mail` bên trong container. Chỉ người vận hành thử nghiệm đọc tệp tương ứng. Mã nhạy cảm, tránh chia sẻ hoặc lưu trong Git. Trong test tự động, thư chỉ nằm trong bộ nhớ.
2. Mã xác minh và đặt lại có hạn 15 phút, mã mời 24 giờ. Đăng nhập đúng email để nhận lời mời ở hồ sơ. Thử dùng lại mã đã nhận và kiểm tra không thể kích hoạt lần thứ hai. Kiểm tra phiên cũ bị từ chối sau đổi mật khẩu. Khi bật Gmail, hệ thống thử lại nếu SMTP tạm thời không phản hồi. Kiểm tra hàng đợi theo hướng dẫn email.
3. Với gói có phí và quyền quản lý billing, tạo một hóa đơn thử cho tháng UTC gần nhất đã kết thúc. Gói phải được đăng ký trước khi tháng đó kết thúc, dữ liệu seed đã có sẵn gói như vậy. Gọi lại phải trả về cùng hóa đơn. Lượt gọi của tháng đang chạy chỉ xuất hiện trong báo cáo ngày và thuộc hóa đơn tháng sau. Chỉ mô phỏng khi `GET /api/v1/payments/options` trả về `sandbox: true`. Trong cùng câu trả lời, `canIssue` cho biết có phát hành hóa đơn được không, `automatic` cho biết hóa đơn có tự phát hành hằng tháng không. Production chỉ phát hành khi `INVOICING_ENABLED=true`: mỗi giờ vào phút 20, backend phát hành hóa đơn của tháng UTC vừa kết thúc cho đến khi đủ. Màn hình thử nghiệm không lấy ảnh QR bên ngoài và không hiển thị tài khoản nhận tiền. Chỉ số tiền khớp hóa đơn đang chờ mới tự chuyển trạng thái PAID. Khoản thừa hoặc khoản khớp số tiền nhưng hóa đơn đã bị hủy được ghi REVIEW_REQUIRED. Chuyển lần hai cho hóa đơn đã trả được ghi DUPLICATE_PAYMENT. Callback thiếu tiền bị từ chối và còn cần kênh đối chiếu sao kê. Không chuyển tiền. Production chặn cả sandbox lẫn thu tiền thật.
4. Khi kiểm tra webhook, dùng receiver nội bộ dành riêng cho test. Các sự kiện gồm `invoice.issued`, `invoice.paid`, `invoice.cancelled`, `subscription.created`, `subscription.cancelled`, `usage.alert` và `webhook.ping` (gửi thử). Kiểm tra outbox và log gửi của ít nhất `subscription.created` và `invoice.paid`. Mỗi sự kiện được gửi tối đa 8 lần với cùng event ID: ngay lập tức, rồi sau 10 giây, 1 phút, 5 phút, 30 phút, 2 giờ, 6 giờ và 12 giờ, tổng cộng khoảng 21 giờ. Hết 8 lần, sự kiện được đánh dấu thất bại và chủ tổ chức nhận thông báo. Lấy danh sách qua `GET /api/v1/webhooks/{id}/failed`. Sau khi sửa receiver và kiểm tra khả năng nhận trùng theo event ID, dùng `POST /api/v1/webhooks/{id}/replay/{eventId}` cho một sự kiện hoặc `POST /api/v1/webhooks/{id}/replay` cho tất cả, với quyền phù hợp. Endpoint đang tạm dừng giữ lại sự kiện và gửi khi được mở lại. Replay có thể gửi HTTP thật tới endpoint đã đăng ký. Khóa ký được mã hóa trong cơ sở dữ liệu khi có `DATA_ENCRYPTION_KEY`; production bắt buộc phải có, và mất khóa này thì mọi khách hàng phải tạo lại khóa ký.

## 5. Đối soát và phục hồi

Dừng tiến trình ghi dữ liệu test rồi chạy từ root với cùng E2E_DATABASE_URL. Lệnh này chỉ dành cho dữ liệu tổng hợp nhỏ, cần quyền tạo DB trong cụm thử.

~~~powershell
node deploy/restore-pilot.mjs
~~~

[Script](../deploy/restore-pilot.mjs) tạo archive trong bộ nhớ tối đa 64 MiB, phục hồi vào DB mới tên `drill_*` và so sánh số dòng từng bảng public. DB phục hồi được giữ để kiểm tra cho tới khi cụm tạm được hủy. Sau đó chạy [SQL chỉ đọc](../deploy/check-pilot.sql) trên bản phục hồi. Có thể chạy riêng truy vấn trên nguồn khi đã thiết lập PGHOST, PGPORT, PGUSER và cơ chế xác thực cho PostgreSQL client.

~~~powershell
psql -X -v ON_ERROR_STOP=1 -d saas_api_platform_test -f deploy/check-pilot.sql
~~~

Trên hệ thống đang chạy, xem thêm việc đang chờ người xử lý (lượt gọi chưa chốt, webhook hỏng, khoản chuyển cần duyệt). Không dùng truy vấn này cho bản phục hồi, vì những việc dở dang lúc sao lưu vẫn còn dở dang ở đó.

~~~powershell
psql -X -v ON_ERROR_STOP=1 -d saas_api_platform_test -f deploy/check-operations.sql
~~~

| Kết quả khác 0 | Xử lý |
|---|---|
| payment_mismatches hoặc unmatched_transfers | Tạm dừng phát hành và xác nhận thanh toán. So mã giao dịch, tổ chức, hóa đơn, VND và số lần thành công. Giữ bằng chứng giao dịch gốc. |
| amount_mismatches | So tổng các dòng phí, VAT, tỷ giá đóng băng và số tiền VND với bản chốt kỳ. |
| usage_mismatches | Đối chiếu request ID, cửa sổ thời gian và số lượt trong breakdown với sổ. Kiểm tra lượt đến trễ trước khi điều chỉnh. |
| stale_usage | Có lượt PENDING quá 25 phút: job đối soát (chạy mỗi 5 phút) không hoạt động. Xem log backend. Không tự chuyển thành DELIVERED khi thiếu bằng chứng. |
| failed_webhooks | Kiểm tra log và receiver trước khi phát lại. Giữ event ID để bên nhận xử lý trùng. |
| transfers_to_review | Mở console, mục Quản trị › Khách hàng & hóa đơn › Giao dịch: gán khoản chuyển vào hóa đơn hoặc ghi nhận đã hoàn tiền. |

Số dòng và bốn chỉ số đối soát ở trên là kiểm tra phạm vi hẹp. Đợt nghiệm thu tiếp theo cần đối chiếu thêm nội dung bản phục hồi, dữ liệu telemetry và thời gian phục hồi theo mục tiêu đã duyệt. Trên máy chủ, việc sao lưu mã hóa ra ngoài máy, kiểm tra phục hồi hằng tuần và các bước phục hồi nằm trong [hướng dẫn VPS](deploy-vps.md#backups). Không phục hồi đè dữ liệu đang phục vụ.

## 6. Kiểm tra stack đầy đủ và kết thúc

Chạy khi stack phát triển có nginx, PostgreSQL, Redis và MongoDB đã sẵn sàng. Script trả mã lỗi nếu thiếu thành phần, trang đăng nhập, liveness hoặc readiness. Nếu `MONGODB_URI` được đặt mà MongoDB không trả lời, trang trạng thái báo hiệu năng giảm dù readiness vẫn đạt. Nếu để trống, MongoDB không xuất hiện trong danh sách.

~~~powershell
node deploy/check-stack.mjs http://127.0.0.1
docker compose config --quiet
docker compose -f docker-compose.test.yml config --quiet
docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod.example config --quiet
~~~

Tệp môi trường mẫu chỉ dùng để kiểm tra cấu hình, các secret mẫu bị backend từ chối trong production. Sau khi lưu kết quả cần giữ, dừng riêng stack test với `docker compose -f docker-compose.test.yml down`. Dữ liệu PostgreSQL nằm trên tmpfs sẽ mất khi container dừng. Không áp dụng lệnh dọn dữ liệu cho stack dùng chung.

## Diễn tập ngắt kết nối PostgreSQL và Redis

Chỉ chạy trên cụm tạm có dữ liệu giả. Hoàn tất migration và build backend trước. Từ thư mục backend, dùng E2E_DATABASE_URL có host 127.0.0.1 và tên saas_api_platform_test, E2E_REDIS_PORT là 16379 hoặc 16380, sau đó chạy `node ../deploy/fault-drill.cjs`. Tắt các tiến trình thử khác trên cụm. Công cụ chạy một ứng dụng riêng với cổng ngẫu nhiên, ngắt từng cầu nối TCP và đóng chúng sau thử nghiệm. Không cần dừng dịch vụ hoặc gửi thư.

Mong đợi hai bản ghi có live=200, unavailable=503, healthy=200 và revocationPreserved=true. Điều tra nếu trạng thái không phục hồi, nếu hạn mức tự cấp lại sau khi rớt mạng, hoặc nếu phiên cũ được chấp nhận. Diễn tập chưa mô phỏng mất dữ liệu bền vững.

## Diễn tập quyền quản trị trên Docker tạm

Từ thư mục gốc với backend Docker đã build, chạy `node deploy/check-production.mjs --drill`. Có thể đặt DRILL_BACKEND_IMAGE thành tag image ứng viên đã build trên máy. Script tạo dự án riêng với PostgreSQL, MongoDB và cả hai Redis (`redis` giữ phiên và hạn mức, `redis-cache` chỉ giữ bản đệm của upstream), không mở cổng, cấm gửi thư và thanh toán. Ứng dụng dùng saas_runtime để đăng ký tài khoản giả và kiểm tra quyền. Bước đánh dấu email đã xác minh là fixture SQL trong DB trống của dự án tạm, không kiểm tra giao thư thật.

Đối chiếu /health, quyền truy cập audit và migration, đăng nhập yêu cầu TOTP, từ chối dùng lại mã, từ chối phiên trước khi cấp quyền và sau khi xoay khóa, đăng nhập lại bằng thiết bị mới. Chờ chu kỳ mới nếu mã của chu kỳ này đã dùng. Script chỉ dọn volume của dự án tạm. Không chạy riêng tệp drill-runtime.cjs.

## Đối soát một tháng đã kết thúc

Từ backend đã build với DATABASE_URL trỏ vào dữ liệu thử nghiệm, chạy `node dist/operations/review-period.js ORG_UUID YYYY-MM 25450`. Thay ba tham số bằng UUID tổ chức, tháng UTC và tỷ giá đối chiếu đã chốt. Không dùng tỷ giá minh họa cho hóa đơn thật. Không đưa thông tin tài chính hoặc đường dẫn DB vào CI công khai.

- Mã thoát 0 và PREVIEW cho biết đã tính được ước tính bằng chính sách thử nghiệm. Đây vẫn là báo cáo đối chiếu.
- Mã thoát 2 và REVIEW cần kiểm tra trường reasons. Với PARTIAL_INVOICE hoặc USAGE_CHANGED, dừng xử lý và đối chiếu sổ sử dụng. Giá, loại gói và mã giảm giá lấy từ bản ghi đăng ký, nên sửa bảng giá không làm đổi kỳ cũ. Với AMOUNT_CHANGED, đối chiếu thời gian giữ gói, tỷ giá và VAT; hóa đơn phát hành trước khi có tính tiền theo ngày (policy delivered-2xx-v1) có thể khác hợp lệ khi gói được mua hoặc hủy giữa tháng.
- Mã thoát 1 báo tham số, quyền truy cập, kỳ chưa kết thúc hoặc nguồn dữ liệu có vấn đề.

Báo cáo chạy bằng giao dịch chỉ đọc. Không cập nhật hóa đơn hoặc khoản thu.
