# SaaS API Platform — Đánh giá và lộ trình đưa vào vận hành

## Tiến độ triển khai trên mã hiện tại

**Quyết định hiện tại — tiếp tục thử nghiệm cục bộ với dữ liệu giả.** Cả sáu giai đoạn đã có thay đổi trong mã hoặc công cụ kiểm thử. P0-A chưa đạt để nhận dữ liệu thật. P0-B chưa đạt để mở bán. Đã cấu hình Gmail cho thử nghiệm gửi tới chính tài khoản trên máy phát triển. Mã cũng hỗ trợ máy chủ SMTP bất kỳ. Chưa duyệt dịch vụ email cho khách hàng, đối tác thanh toán hoặc môi trường staging. Giữ thu tiền thật, thanh toán giả lập trên production và tự động triển khai ở trạng thái tắt.

Các Phase dưới đây tương ứng với sáu hàng của lịch ở mục 5. Trạng thái phản ánh **kết quả kiểm tra tại máy phát triển**, không suy ra số tuần đã trôi qua hay phần trăm sẵn sàng. Xem [hướng dẫn chạy, xử lý lỗi và phục hồi](PILOT_RUNBOOK.md) và [giao diện xác thực](EMAIL_AND_ACCESS.md#ảnh-giao-diện-thử-nghiệm).

| Phase | Đã triển khai và có thể kiểm tra | Điều kiện còn mở trước khi đóng Phase |
|---|---|---|
| 1 · Môi trường và quy tắc (A1, B1) | Tách Compose thử nghiệm, kiểm tra tên và máy chủ DB trước khi xóa dữ liệu, cổng local chỉ bind loopback. Production chặn seed, bỏ tài khoản demo và upstream mẫu, tắt thanh toán. Định nghĩa cách đếm lượt bên dưới. | Dựng staging từ SHA đã qua CI, nghiệm thu tài khoản DB riêng và cấp quản trị trên staging với người vận hành, duyệt ma trận quyền và chính sách gói. |
| 2 · Danh tính và gateway (A2–A4) | Tách trang khôi phục, hỗ trợ liên kết và mã một lần. Có hộp thư thử và hàng đợi Gmail với giới hạn người nhận ở development. Ở production, kiểm tra xác minh email cho quyền ghi và route theo vai trò, yêu cầu TOTP cho quản trị viên nền tảng. Kiểm tra lại phiên và quyền ở HTTP, socket, thu hồi khi đổi mật khẩu, đăng xuất gửi cả hai token. Phân tách cache theo key và ngữ cảnh, bỏ qua trường hợp nhạy cảm, từ chối khi không thể kiểm tra body bắt buộc che, giới hạn lúc chờ header upstream. | Diễn tập cấp và thu hồi TOTP, khôi phục quyền quản trị, theo dõi thư lỗi và giao thư đầu cuối trên staging. Mở rộng ma trận đã thử trên hai tổ chức sang các route nhạy cảm còn lại, nhiều instance và định dạng PII thực tế. |
| 3 · Vận hành (A5–A8) | Tách liveness và readiness, Redis reconnect và hạn chế fallback trong production. CI và Docker dùng Node 22 cho backend và sample, Node 24 cho Angular 21 và Portal. Đã diễn tập ngắt Redis và PostgreSQL cục bộ. CI dựng và đẩy image theo SHA khi được bật. Job deploy kiểm tra SHA và digest trong manifest, chờ dịch vụ, thăm dò API. Có script sao lưu mã hóa ra ngoài máy, kiểm tra khôi phục hằng tuần và theo dõi máy chủ gửi cảnh báo. Có script smoke qua proxy, kiểm tra SQL và diễn tập khôi phục PostgreSQL trên máy. | Diễn tập mất Redis và PostgreSQL trên staging, kiểm tra nguồn gốc image và build sạch qua CI, rollback thực tế, chạy thật sao lưu ngoài máy và cảnh báo đến người trực, PITR. |
| 4 · Sử dụng và hóa đơn (B1–B3) | Áp RPM theo tổ chức bên cạnh giới hạn key và API. Thêm UsageEvent, báo cáo ngày UTC, cảnh báo và hóa đơn từ lượt đã hoàn tất. Lưu chi tiết phí, VAT, tỷ giá và VND. Làm tròn thập phân ở từng bậc, giảm giá và thuế. Báo giá và hóa đơn cùng đọc tỷ giá cấu hình. Ràng buộc duy nhất theo tổ chức và tháng. Có báo cáo chỉ đọc cho kỳ đã kết thúc và phát hiện chênh lệch. | Đã có một gói mỗi thời điểm, giữ giá lúc mua, tính theo thời gian giữ gói và tự lập hóa đơn ([ADR 0008](adr/0008-billing-by-month-and-held-plan.md)). Còn duyệt chính sách với nghiệp vụ, thuế và hóa đơn hợp lệ, đối soát dữ liệu cũ. |
| 5 · Thanh toán và webhook (B4–B5) | Sandbox bỏ QR bên ngoài và tài khoản nhận. Callback khớp VND của hóa đơn PENDING mới được xác nhận. Khoản thừa hoặc trả đúng số tiền cho hóa đơn bị hủy vào REVIEW_REQUIRED. Khoản chuyển không khớp hóa đơn nào được lưu lại để quản trị viên quyết định. Mọi sự kiện webhook lưu cùng giao dịch trong PostgreSQL, thử 8 lần trong khoảng 21 giờ, phát lại từng sự kiện hoặc tất cả, có kiểm tra quyền và audit. | Đối tác và giao dịch sandbox của đối tác, sao kê, quy trình hoàn tiền ở ngân hàng, kiểm tra sự cố khi chạy nhiều worker. |
| 6 · Hợp đồng và nghiệm thu (P1–P2) | Xuất lại OpenAPI và kiểu cho Angular, Next.js. Cả 113 thao tác đều mô tả phản hồi, và bộ tích hợp đối chiếu từng phản hồi thật với tài liệu. Thêm Playwright cho console và portal, kiểm tra sử dụng với 201 lượt gọi. | Kiểm tra qua Caddy, MongoDB và k6 ở tải kéo dài, theo dõi OpenTelemetry, vòng đời dữ liệu, onboarding và pilot có giám sát. Quyết định HA theo SLO. |

### Quyết định áp dụng cho thử nghiệm

- Đơn vị là một phản hồi gateway 2xx có sự kiện hoàn tất gửi ở máy chủ, gồm cả cache hit. Thời điểm tính kỳ là lúc bắt đầu yêu cầu theo UTC. Không tính 3xx, 4xx, 5xx, kết nối ngắt trước khi gửi xong hoặc lượt đang chờ. Sự kiện hoàn tất tại máy chủ chưa chứng minh client đã đọc đủ dữ liệu.
- Ghi trước khi gửi 2xx vào PostgreSQL. Sổ bị lỗi có thể làm tăng độ trễ hoặc chặn phản hồi. Nếu còn PENDING trong kỳ, dừng tạo hóa đơn. Job đối soát chuyển lượt PENDING quá 15 phút thành ABORTED, không tính tiền và ghi log để điều tra. Trace vẫn phục vụ phân tích.
- Mỗi tổ chức có một gói tại một thời điểm. RPM của gói áp cho cả tổ chức. Không có gói thì giữ giới hạn theo key và API. Mua gói khác nghĩa là đổi gói ngay. Mỗi tháng tính phí nền của từng gói theo thời gian giữ, còn 1.000 lượt miễn phí và bậc giá chỉ tính một lần cho cả tháng.
- Áp dụng ROUND_HALF_UP tới cent cho từng bậc giá, chiết khấu và VAT, rồi làm tròn VND tới đồng. Kiểm thử 999, 1.000, 1.001, 1.003, 9.999, 10.000, 10.001 và 10.002 lượt cho METERED và TIERED. Kiểm tra 19,99 USD × 25.450 cho 508.746 đồng khi VAT bằng 0. Đây là chính sách thử nghiệm, cần duyệt trước khi áp dụng thương mại.
- HTTP E2E xác nhận bốn yêu cầu tạo đồng thời trả cùng một hóa đơn. Tập dữ liệu kiểm tra loại trừ tổ chức khác, lượt của kỳ trước, ABORTED và chặn tạo khi còn PENDING.
- Hóa đơn thử nghiệm tính cho tháng UTC gần nhất đã kết thúc, chờ thêm 15 phút sau khi hết tháng để đối soát lượt cuối. Gọi lại trả hóa đơn cũ. Gói đang có lúc hết tháng được tính, kể cả khi hủy sau đó. Ngày hủy lưu ở `cancelled_at`, hủy lại không làm đổi ngày này. Mua lại gói tạo một đăng ký mới từ ngày mua lại. Giá, loại gói, RPM và mã giảm giá được lưu vào đăng ký lúc mua, nên sửa bảng giá chỉ ảnh hưởng người mua sau. Mã giảm giá trừ vào phí của gói (trước VAT) mỗi tháng cho đến khi hủy. Chỉ gửi một thư thử qua SMTP đến chính tài khoản cấu hình theo phê duyệt. Chưa triển khai bên ngoài hoặc thu tiền.

### Nhật ký nghiệm thu cục bộ

**469/469 kiểm thử đạt** qua bảy nhóm trên máy phát triển. Gồm 307 unit backend, 44 tích hợp, 39 console, 48 Portal, 13 upstream, 15 trình duyệt và 3 kiểm tra phát hành. Kiểm tra 201 lượt và diễn tập phục hồi tính riêng. Mã đang ở working tree dựa trên ce98df0. Cập nhật ngày 21/12/2026.

| Kiểm tra | Kết quả |
|---|---|
| Backend | Lint, định dạng, typecheck, build ứng dụng và seed đạt. 307/307 unit test, 36 suite, 68,8% dòng. 44/44 kiểm thử tích hợp HTTP, Socket.IO và lệnh vận hành với PostgreSQL 16 và Redis 7, gồm kiểm tra TOTP dùng lại, thay khóa và thu hồi phiên. |
| Phát hành | 3/3 kiểm thử manifest và câu lệnh. Kiểm tra cấu hình Docker, quyền runtime, diễn tập mất phụ thuộc và phục hồi dữ liệu tính riêng. |
| Email | Xác thực SMTP thành công. Gmail chấp nhận một thư thử tới chính chủ, chưa xác nhận thư vào Inbox. Kiểm thử tự động dùng dữ liệu giả và không gửi thư ra ngoài. [Quy trình Gmail, xác minh email và TOTP](EMAIL_AND_ACCESS.md). |
| Giao diện và upstream | Console Angular 21 đạt 39/39, lint và build production đạt. Portal 48/48, lint, định dạng, typecheck và build 66 trang tĩnh đạt. Sample upstream 13/13 và build đạt. |
| Trình duyệt | 15/15 Playwright trên Chrome với Nest, Angular đã build và upstream cục bộ. Gồm hiển thị trên điện thoại, bỏ mã khỏi URL, kiểm tra mật khẩu và yêu cầu TOTP. Các kịch bản giao diện mới giả lập phản hồi API xác thực. Bộ 15 bài chạy qua loopback. Chạy lại 4/4 bài xác thực qua nginx trên Docker thành công, không cộng lặp vào tổng. |
| Đo ngắn | 1 lượt làm nóng, 100 HIT và 100 MISS, mỗi đợt 5 yêu cầu đồng thời. Lần chạy cuối ghi nhận HIT p95/p99 là 60/90 ms, MISS là 29/32 ms. Báo cáo ngày khớp 201 lượt với 100 HIT và 0 PENDING. Mẫu nhỏ, chưa đủ để kết luận công suất. |
| Migration và phục hồi | Prisma diff không có sai khác. Khôi phục sang DB riêng cùng máy, kiểm tra số dòng sau phục hồi với 7 migration trong mã nguồn. [Diễn tập tự động](../deploy/restore-pilot.mjs) kiểm tra số dòng của cả 24 bảng public. Cả 6 bộ đếm của [SQL đối soát](../deploy/check-pilot.sql) bằng 0 trên mẫu thử. |
| Docker tại máy | Kiểm tra cấu hình ba Compose đạt. Đã sao lưu PostgreSQL trong volume cục bộ trước khi áp migration thứ 7. Đã đối chiếu bảy migration và hàng đợi thư rỗng trước khi cập nhật riêng backend và console, giữ tag cũ trên máy. Backend và Portal báo healthy, nginx đã nạp lại cấu hình. Trang đăng nhập, đăng ký, khôi phục, API live, health và trang chủ Portal đều trả HTTP 200 sau khi theo chuyển hướng. Backend nhận đúng cấu hình Gmail development. |
| Giới hạn | Bộ HTTP dùng PostgreSQL và Redis riêng. Backend dùng bản TypeScript biên dịch tại máy với image runtime Node 22 có cùng khai báo dependency và schema. Console dùng đầu ra build Angular trên máy đóng gói với nginx. Portal giữ nguyên image đang chạy với kiểm tra sức khỏe IPv4. Chưa kiểm tra bản dựng sạch toàn bộ Compose, CI trên SHA thực, Caddy và TLS, giao thư khôi phục thật, canary, rollback hoặc sao lưu ngoài máy. |

### Cập nhật 24/12/2026 · Hoàn thiện toàn bộ luồng

Bảng số liệu bên trên là của lần nghiệm thu 21/12. Đợt này chạy trên PostgreSQL 16 riêng, **không có Redis, MongoDB, Docker và email thật**.

| Kiểm tra | Kết quả |
|---|---|
| Backend | 530/530 unit, 77,8% dòng. Tích hợp 79/80: ca `/health` cần Redis thật. |
| Console, Portal, upstream mẫu | 232/232, 148/148 và 14/14 |
| Trình duyệt | 37/37 Playwright trên Chrome, gồm cả portal |
| Script triển khai | 40/40 |

- **Gateway.** Chuyển tiếp đúng đường dẫn và phần thân như khách gửi. Tường lửa và danh sách IP của key hiểu IPv6. Sửa được API key. Cache có thể nằm ở Redis riêng, lỗi cache không làm hỏng cuộc gọi.
- **Tính tiền.** Xem [ADR 0008](adr/0008-billing-by-month-and-held-plan.md). Quản trị viên hủy được hóa đơn chưa trả và xử lý khoản chuyển không khớp.
- **Webhook.** Tám lần thử trong khoảng 21 giờ, tạm dừng và sửa endpoint, gửi lại tất cả. Khóa ký được mã hóa bằng `DATA_ENCRYPTION_KEY`, **bắt buộc trên production**.
- **Hỗ trợ.** Ticket thuộc tổ chức. Hai phía đều nhận thông báo. Thời gian chờ khách không tính vào hạn SLA.
- **Tổ chức và tài khoản.** Đổi tên, chuyển quyền sở hữu, rời tổ chức, tạm ngưng tổ chức. Giới hạn số lần đoán mật khẩu và mã. Chủ sở hữu đọc được nhật ký hoạt động của tổ chức.
- **Hợp đồng API.** Phản hồi chỉ gồm các trường đã mô tả, không còn cột nội bộ.
- **Console và portal.** Số, tiền và ngày viết theo ngôn ngữ đang chọn. Portal có tài liệu đầy đủ, bản nháp điều khoản và quyền riêng tư (ẩn với công cụ tìm kiếm, **chưa được duyệt pháp lý**).
- **Vận hành.** Gửi thư qua SMTP bất kỳ, MongoDB là tùy chọn, CI dựng image, [sao lưu](../deploy/backup.mjs), [kiểm tra khôi phục](../deploy/restore-check.mjs) và [theo dõi máy chủ](../deploy/watch.mjs). Các script này mới chạy qua kiểm thử, chưa chạy trên máy chủ thật.
- **Trước khi cập nhật backend**, chạy bốn migration ngày 23/12 bằng `npx prisma migrate deploy`.
- **Đường dẫn API đã đổi:** `users/change-password` thành `auth/change-password`, `payments/sandbox` thành `payments/options`. Lệnh `first-admin.js` thành `admin-access.js first`.

### Cập nhật 22/12/2026 · Sửa lỗi sau đợt rà soát

Đợt này chạy trên PostgreSQL 16 và Redis 7.4 riêng, **không có MongoDB, Docker và email thật**: 379/379 unit backend, 144/144 console, 48/48 Portal, 26/26 trình duyệt, 6/6 kiểm tra phát hành và thư viện. Tích hợp đạt 60/61 ở lần chạy cuối vì máy không còn Redis: ca `/health` cần Redis thật, trước đó đã đạt khi có Redis. Diễn tập ngắt Redis và PostgreSQL đạt ở lần chạy trước. Cần chạy lại trên staging đủ dịch vụ trước khi phát hành.

- Khách ngắt kết nối trước khi upstream trả lời từng làm dừng cả tiến trình backend. Đã xử lý lỗi của luồng phản hồi upstream và thêm kiểm thử.
- Lỗi do phía khách (ngắt giữa chừng, gửi thân yêu cầu quá chậm) không còn mở circuit breaker của API.
- Ghi chú nội bộ của ticket chỉ trả về cho nhân viên hỗ trợ.
- Hủy gói lần hai không đổi ngày hủy. Mã giảm giá đi vào hóa đơn. Console có nút hủy gói và cảnh báo khi giữ hai gói.
- Đổi tổ chức tải lại dữ liệu của trang đang mở. Trang trạng thái báo không kết nối được khi API ngừng.
- Migration thứ 8 `20261222000000_subscription_cancellation_and_coupon` phải chạy trước khi cập nhật backend.
- Tắt tiến trình khi đang có khách gọi từng bị treo hoặc dừng đột ngột, và cuộc gọi vừa phục vụ không được ghi nhận để tính tiền. Nay backend trả lời xong, ghi xong [việc nền](../saas-api-platform-backend/src/shared/background/background-tasks.service.ts) rồi mới đóng Redis và PostgreSQL. Mất Redis giữa chừng không còn làm dừng tiến trình. Image chạy `node` trực tiếp nên nhận được tín hiệu dừng.
- Giờ lưu trong PostgreSQL từng lệch theo múi giờ của máy chủ nếu máy chủ không đặt UTC, làm sai biểu đồ theo giờ, lượt dùng theo ngày và lệnh rà soát kỳ. [Mọi kết nối](../saas-api-platform-backend/src/shared/prisma/pg-adapter.ts) nay dùng UTC, và DB kiểm thử cố ý đặt giờ Việt Nam. Image PostgreSQL trong Compose mặc định UTC nên không bị ảnh hưởng. **DB cài trực tiếp trên máy với múi giờ khác thì dữ liệu cũ sẽ hiện sớm hơn đúng phần lệch đó.**
- Chính sách endpoint chọn theo đường dẫn hẹp nhất, không phân biệt chữ hoa, nên chính sách rộng không tắt được phần che PII. Object và danh sách trong trường nhạy cảm bị che toàn bộ. Phản hồi rỗng không còn bị chặn 502.
- Thân yêu cầu quá 1 MB hoặc sai định dạng trả 413/400 thay vì 500. Đường dẫn dài vẫn được ghi trace.
- API key không nhận hạn đã qua, hiện "Hết hạn" trên console và giữ quyền khi đổi slug của API.
- Mã giảm giá không quá 100% và có ngày hết hạn. Marketplace không còn điền sẵn mã.
- Nhật ký audit có thêm: đổi và đặt lại mật khẩu, nhận lời mời, gói, mã giảm giá, đăng ký và hủy gói, lập hóa đơn, chính sách endpoint, quy tắc tường lửa.
- Ticket hiện đúng trạng thái quá hạn SLA, có phân trang. Khách không còn thấy ô đổi trạng thái. Nhân viên viết được ghi chú nội bộ.
- Đăng nhập xong quay lại trang đang mở. CI nạp dữ liệu mẫu để bài mua gói không bị bỏ qua.
- Thư viện backend đã vá các lỗi có bản sửa tương thích. CI chạy [kiểm tra lỗ hổng](../deploy/check-dependencies.mjs): lỗi mức cao hoặc nghiêm trọng chưa ai xem xét sẽ chặn bản phát hành. Năm lỗi được chấp nhận tạm có ghi lý do và hết hạn 31/03/2027. Sửa dứt điểm cần nâng phiên bản chính của NestJS và Mongoose.
- [Dọn nhật ký hằng đêm](../saas-api-platform-backend/src/modules/observability/application/log-retention.service.ts) lúc 03:17 giờ Việt Nam: trace và nhật ký webhook quá 30 ngày, thông báo quá 90 ngày. Đổi bằng `LOG_RETENTION_DAYS` và `NOTIFICATION_RETENTION_DAYS`. Không xóa dữ liệu tính cước, hóa đơn, audit và webhook còn chờ gửi. **Lần chạy đầu trên DB đang có sẽ xóa phần đã quá hạn.**
- Quản trị viên tìm, khóa và mở khóa tài khoản, xem gói và hóa đơn của mọi khách hàng. Khóa tài khoản làm mất mọi phiên ngay lập tức nhưng **không** dừng API key của tổ chức.
- Hóa đơn, thanh toán, cảnh báo hạn mức và phản hồi ticket được gửi thêm qua email khi bật Gmail. Chưa thử với hộp thư thật. Migration thứ 9 `20261222100000_account_language_and_notification_email` phải chạy trước khi cập nhật backend.
- Vai trò, trạng thái và mức ưu tiên trên console hiện theo năm ngôn ngữ thay vì mã thô.
- Mọi trang có dữ liệu phân biệt đang tải, không tải được và không có gì, kèm nút thử lại ([bài kiểm thử chung cho 21 trang](../saas-api-platform-frontend/src/app/features/page-states.spec.ts)). Trước đó máy chủ lỗi vẫn hiện là "chưa có dữ liệu" hoặc số 0.
- Bấm đúp vào nút tạo hoặc gửi chỉ gửi một yêu cầu. Thao tác bị từ chối luôn có thông báo.
- Phản hồi ticket, hóa đơn và thanh toán hiện ngay cùng số trên chuông, không cần tải lại. Kết nối trực tiếp tự nối lại sau khi token truy cập hết hạn.
- Hộp thoại và câu hỏi xác nhận dùng chung một thành phần, đóng được bằng Esc. Bảng trên điện thoại hiện thành thẻ. Quy tắc tường lửa mới không còn điền sẵn dải IP.
- **`GET /api/v1/invoices/me` nay trả về theo trang** (`page`, `size`), không còn là một mảng. Khách gọi thẳng API này phải đọc `data.content`.
- Nhật ký an ninh lọc được theo hành động và tìm theo email hoặc nội dung.

### Nhật ký triển khai bổ sung theo thứ tự ưu tiên

#### A1 · Khởi tạo và phân quyền vận hành

- Tách job migration và tài khoản kết nối của backend trong Compose production. [Quyền PostgreSQL](../deploy/runtime-grants.sql) giới hạn quyền trên schema public, bỏ qua lịch sử Prisma, chỉ cho đọc và ghi thêm ở audit_logs. Cần DBA cấp login riêng trước khi chạy lần đầu. [Chỉ dẫn triển khai](deploy-vps.md).
- [Lệnh cấp quyền quản trị](../saas-api-platform-backend/src/operations/admin-access.ts) chỉ nhận người dùng hiện có, đang hoạt động, đã xác minh và có khóa TOTP. Khi áp dụng sẽ thu hồi phiên cũ và ghi audit trong cùng giao dịch.
- Đã kiểm tra cấu hình Compose, [kiểm thử bootstrap](../saas-api-platform-backend/test/bootstrap.e2e-spec.ts) và [quyền runtime](../saas-api-platform-backend/test/runtime-role.e2e-spec.ts) trên PostgreSQL cô lập. Hai lệnh đồng thời chỉ tạo một quản trị. Quyền DDL, TRUNCATE và sửa audit đều bị chặn. Chưa tạo tài khoản thật hoặc triển khai production. API đã khởi động với saas_runtime trên mạng Docker tạm. Vẫn cần chạy toàn bộ luồng nghiệp vụ với role này trên staging.

#### A2–A3 · Thành viên, phiên và dữ liệu theo tổ chức

- [Bảy bài tích hợp](../saas-api-platform-backend/test/isolation.e2e-spec.ts) đạt trên PostgreSQL, Redis và Socket.IO thật. Kiểm tra OWNER, ADMIN, DEVELOPER, SUPPORT, VIEWER ở hai tổ chức qua quyền thành viên, CSV, PDF khác tổ chức, danh sách, nhật ký, lỗi và đổi khóa webhook, sự kiện realtime. Bản xem trước webhook ẩn cả khóa ngắn.
- Lời mời hết hạn, bị thu hồi, gửi lại, sai tài khoản bị từ chối. Khi nhận đồng thời, chỉ một yêu cầu thành công. Bảo toàn chính sách quyền hiện tại, gồm quyền ghi webhook của DEVELOPER, chờ duyệt nghiệp vụ.
- Đổi vai trò hoặc xóa thành viên đang hoạt động tăng sessionVersion trong giao dịch cùng audit. Người đó phải đăng nhập lại trên tất cả thiết bị và tổ chức. Hai tab bị ngắt trước khi nhận sự kiện mới sau thu hồi, không thể kết nối lại bằng JWT cũ ngay cả khi được trả lại vai trò. Socket kiểm tra lại trước khi phát từng lô, ngắt client có hàng đợi quá 128 sự kiện. Cần đo tải và độ trễ đa instance trên staging.
- [Diễn tập thay thiết bị TOTP](../deploy/drill-runtime.cjs) đạt với image backend ứng viên, dữ liệu tổng hợp và đăng nhập qua API. Đã thử đăng ký, giả lập xác minh bằng SQL trong DB trống, chạy admin-access ở hai chế độ, từ chối phiên trước khi nâng quyền, yêu cầu TOTP và từ chối dùng lại mã. Sau khi cấp khóa khác và khởi động lại API, cả access token lẫn refresh token cũ đều trả 401. Mã thiết bị mới đăng nhập được ở chu kỳ kế tiếp. Lần đầu thấy 401 khi thử ngay, Redis giữ giới hạn theo tài khoản mỗi 30 giây. Chưa nghiệm thu quy trình xác minh danh tính với người vận hành.

#### A4 · Gateway và dữ liệu nhạy cảm

- [Kiểm thử thực qua upstream cục bộ](../saas-api-platform-backend/test/gateway.e2e-spec.ts) đã qua với hai API key, hai ngôn ngữ, đổi địa chỉ và bật policy khi còn cache. PATCH chỉ đổi URL giữ nguyên thời hạn cache, timeout và RPM. Các key và ứng dụng của cùng tổ chức dùng chung một bản cache, vì upstream không nhận key. IP, User-Agent và header trace không tách bản cache. Upstream trả `Vary` theo các header đó thì phản hồi không được lưu. Namespace cache v5 tránh tái sử dụng bản cũ.
- [Bộ che phản hồi](../saas-api-platform-backend/src/modules/gateway/domain/mask-response.ts) kiểm tra JSON trước khi xử lý, đọc ký tự escape, nhận diện trường nhạy cảm lồng nhau, giữ nguyên số nguyên lớn không liên quan. Khi bắt buộc che, phản hồi sai định dạng, nén, XML, quá 1 MiB hoặc stream quá giới hạn bị chặn với 502. Đã xử lý sự kiện lỗi khi chủ động hủy luồng bị chặn.
- Phạm vi là JSON, application/*+json và text/plain UTF-8. Với văn bản thuần chỉ che mẫu email, số thẻ và điện thoại đã định nghĩa. Không đảm bảo che mọi PII, tên thuộc tính hoặc header tùy chỉnh. Cần duyệt mẫu dữ liệu đại diện của từng khách hàng.

#### A5 · Sự cố phụ thuộc

- [Diễn tập tự động](../deploy/fault-drill.cjs) cắt riêng đường TCP của tiến trình thử đến Redis và PostgreSQL. Chạy mã cấu hình production với DB test, khóa ngẫu nhiên, thanh toán và thư tắt. Cả hai tình huống cho /live 200 và /health 503, sau khi nối lại /health tự trở về 200. Redis mất kết nối thì chặn kiểm tra phiên, khóa dùng một lần và cấp hạn mức. Danh sách thu hồi và quota được giữ sau nối lại.
- Lần đo đầu tiên trên loopback phát hiện và hồi phục trong 59/235 ms với Redis và 37/154 ms với PostgreSQL. Đây là kết quả ngắt kết nối, chưa đo hỏng ổ đĩa, mất dữ liệu hoặc failover. Phép thử đã được thêm vào workflow. Chưa có kết quả CI từ xa.
- Health check giới hạn 1,5 giây cho từng phụ thuộc và song song hai phép thử. Cần đo cảnh báo và diễn tập lỗi máy chủ thật trên staging.

#### A6 · Nâng cấp console

- Đã build lần lượt qua Angular 19, 20 và chuyển console sang Angular 21.2.28 với Node 24, TypeScript 5.9, Jest 30. Đã đồng bộ Dockerfile và CI theo [bảng tương thích Angular](https://angular.dev/reference/versions).
- Chuyển các template còn lại sang @if, @for và các dịch vụ sang inject(). Kiểm tra lại kiểu sinh từ OpenAPI, lint, 39/39 kiểm thử và build production đều đạt. Không tìm thấy mật khẩu demo trong bản build. Đã qua 15/15 bài Playwright trên bản mới. npm ci --dry-run ở thư mục trống đạt cho cả frontend và backend. Cần xác minh CI cài mới từ lockfile và đo lại trải nghiệm trên staging.

#### A7 · Mạng nội bộ và tài khoản dịch vụ

- [Mẫu Compose](../docker-compose.prod.yml) chỉ nối PostgreSQL, Redis, MongoDB và job migration vào mạng nội bộ. Mỗi dịch vụ dùng bí mật riêng. Backend dùng login PostgreSQL saas_runtime và tài khoản MongoDB chỉ đọc/ghi DB telemetry. Redis dùng mật khẩu riêng theo môi trường.
- [Diễn tập Docker](../deploy/check-production.mjs) đã khởi tạo ba dịch vụ trong dự án tạm, chạy migration và cấp quyền. Đăng nhập ứng dụng thành công, không thể sửa audit hoặc lịch sử migration. Redis và MongoDB từ chối truy cập dữ liệu ẩn danh. Đã dọn dự án và volume thử. Đã dùng role runtime để ghi người dùng, tổ chức và audit qua API trong DB tạm. Chưa xác minh xoay bí mật trên volume cũ, sao lưu ngoài máy, PITR hoặc phục hồi toàn cụm.

#### A8 · Kiểm soát gói phát hành

- [Kiểm tra phiên bản phát hành](../deploy/release.mjs) buộc manifest khớp SHA và dùng digest cho bảy image. Backend và job migration dùng cùng image. Job triển khai cần môi trường production, biến cho phép và manifest do người vận hành chuẩn bị. Giữ tắt triển khai. Không gửi image hoặc mã nguồn ra ngoài.
- [Kiểm thử phát hành](../deploy/release.test.mjs) đạt, gồm từ chối tag có thể thay đổi, sai SHA, kiểm tra Compose đã render và giới hạn rollback vào ba dịch vụ ứng dụng. Đây là kiểm tra cấu hình và lệnh. Chưa thực hiện phát hành, chưa xác minh nguồn gốc image, rollback thực, cảnh báo ngoài máy hoặc phê duyệt của người trực.

#### B1–B3 · Đối soát kỳ đã kết thúc

- [Công cụ chỉ đọc](../saas-api-platform-backend/src/operations/review-period.ts) nhận UUID tổ chức, tháng UTC và tỷ giá đối chiếu. Đọc cùng một snapshot, chỉ tính DELIVERED 2xx trong [đầu tháng, đầu tháng tiếp theo), phát hiện lượt đến muộn so với hóa đơn và giữ nguyên số tiền đã phát hành. Nếu gói hoặc giá đã thay đổi, có nhiều gói tính usage, thiếu gói hoặc còn PENDING, yêu cầu rà soát.
- [Hai kiểm thử PostgreSQL](../saas-api-platform-backend/test/period.e2e-spec.ts) đạt. Đã kiểm tra giao năm, ngày nhuận, biên tháng, tổ chức khác, cache hit, ABORTED, thay giá, hủy gói, giao hàng muộn, chạy lại không đổi kết quả. Không phát hành hóa đơn mới, không gọi đối tác.
- Bản xem trước dùng chung phép tính với hóa đơn, gồm giá lúc mua và phân bổ phí giữa kỳ. Cần thống nhất chính sách trước khi kết toán thương mại. Production chỉ lập hóa đơn khi `INVOICING_ENABLED=true`.

### Ưu tiên cho đợt kế tiếp

1. Hoàn thiện A1–A4 trên staging với dữ liệu giả. Chạy toàn bộ nghiệp vụ với role runtime, thử mất thiết bị TOTP và khôi phục quản trị theo quy trình có giám sát. Kiểm tra các route chưa phủ, quyền socket trên nhiều instance, dữ liệu PII đại diện và cảnh báo thư lỗi.
2. Nghiệm thu A5–A8. Chạy CI từ SHA cố định, kiểm tra image, thử qua Caddy với TLS, đo tải dài và mất phụ thuộc. Phục hồi từ bản sao ngoài máy, kiểm tra PITR, rollback ứng dụng và ghi thời gian khôi phục cùng mức mất dữ liệu.
3. Duyệt chính sách B1–B3 đã ghi ở [ADR 0008](adr/0008-billing-by-month-and-held-plan.md). Diễn tập nhiều worker và kiểm tra B4–B5 với sandbox khi có đối tác. Đối soát song song trước khi xem xét mở bán.

---

## Đánh giá gốc và tiêu chí nghiệm thu

Các nhận xét hiện trạng ở mục 1–5 và danh sách sprint ban đầu ở mục 7 mô tả mã trước khi triển khai. Khi có khác biệt, ưu tiên bảng tiến độ phía trên và mã hiện tại. Các ô ở mục 6 chỉ đánh dấu khi đủ bằng chứng cho toàn bộ điều kiện phát hành.

**Mốc đánh giá** là commit `ce98df0`, đối chiếu với [prompt dự án](AI_PROJECT_PROMPT.md) và [bản đồ mã nguồn](AI_SOURCE_MAP.md). Mục tiêu giả định là một SaaS nhiều tổ chức, có dữ liệu khách hàng, thu tiền qua VietQR và bán hạn mức API. Nếu chỉ dùng làm demo, có thể duy trì môi trường demo nội bộ với dữ liệu giả và truy cập được kiểm soát.

## 1. Quyết định phát hành

| Môi trường | Khuyến nghị hiện tại | Điều kiện để chuyển bước |
|---|---|---|
| Demo nội bộ | Phù hợp về chức năng | Tách hẳn tài khoản, dữ liệu, mạng và thanh toán thử. Chạy smoke test trên bản cần trình diễn. |
| Thử nghiệm giới hạn với dữ liệu thật | Chưa mở | Hoàn tất P0-A, diễn tập phục hồi, có người trực và giới hạn lưu lượng. Chưa thu tiền, không hứa SLA. |
| Khách hàng trả phí | Chưa mở | Hoàn tất P0-A và P0-B, chạy đối soát song song, nghiệm thu với đối tác thanh toán và vượt kiểm tra phát hành ở mục 6. |
| Mở rộng đại trà | Sau pilot | Hoàn tất P1, có bằng chứng tải, chi phí và khả năng xử lý sự cố phù hợp cam kết. |

Ưu tiên giữ NestJS modular monolith. Việc tách microservice, chuyển sang Kubernetes hay thêm cơ sở dữ liệu sẽ làm tăng số thành phần phải vận hành trong khi các điểm chặn chính nằm ở quyền truy cập, tính tiền và phục hồi.

### Bằng chứng và giới hạn

Đã kiểm tra tĩnh luồng chính, giao diện, Prisma, migration, test, Dockerfile, Compose, Caddy, CI và tài liệu triển khai. Hai lệnh `docker compose config --quiet` và `docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod.example config --quiet` thành công. Chúng chỉ xác nhận Compose phân giải được cấu hình. Docker Engine trên máy chưa hoạt động. Chưa chạy lại unit, E2E, build, benchmark, khôi phục, giao dịch thật hoặc xác minh VPS. Chưa biết hệ thống giám sát, sao lưu và quy trình thủ công bên ngoài repo. Các kết luận về hành vi là từ mã tại mốc trên.

### Nền tảng nên giữ

| Mảng | Đã có | Việc còn thiếu quan trọng nhất |
|---|---|---|
| Kiến trúc | 7 module NestJS, quy tắc import, 20 model Prisma, migration, client sinh kiểu | Giữ hợp đồng khi đổi schema và nâng runtime |
| Gateway | Stream, giới hạn nguyên tử Redis Lua, kiểm tra địa chỉ upstream, circuit breaker, tracing | Ràng buộc cache với ngữ cảnh dữ liệu, bảo đảm chính sách che dữ liệu |
| Danh tính | JWT ngắn hạn, refresh rotation, quyền theo tổ chức, audit | Xác nhận chủ sở hữu email, thu hồi quyền xuyên HTTP và socket |
| Thương mại | Báo giá, hóa đơn, chữ ký callback, xử lý trùng mã giao dịch | Sổ sử dụng bền vững, chốt kỳ, quyền theo gói, đối soát |
| Trải nghiệm | Console Angular, portal Next.js, 5 ngôn ngữ, tài liệu, playground, ticket SLA | Khôi phục tài khoản, tự phục vụ, công bố đúng giới hạn, hỗ trợ vận hành |
| Chất lượng | CI lint, test, kiểm tra migration, OpenAPI, Playwright và cấu hình triển khai | Phát hành đúng bản đã test, diễn tập lỗi và khôi phục trên staging |

## 2. P0-A — Trước dữ liệu thật

Mỗi mã bên dưới có thể chuyển thành một đầu việc. Thứ tự trong bảng là ưu tiên đề xuất. Các việc độc lập có thể triển khai song song.

| Mã và phụ trách | Quan sát từ mã và tác động | Thay đổi đề xuất | Bằng chứng để đóng việc |
|---|---|---|---|
| A1 · Vận hành + backend | [Compose](../docker-compose.prod.yml) bật sandbox mặc định, chạy sample upstream, có biến seed. [Hướng dẫn VPS](deploy-vps.md) phục vụ demo và mô tả đặt lại mật khẩu định kỳ. | Tách cấu hình demo, staging, production. Cho production chạy với thanh toán tắt hoàn toàn cho tới B4. Loại tài khoản mẫu, seed định kỳ, ngoại lệ mạng của demo và thao tác mô phỏng khỏi production. Tách khởi tạo admin/danh mục khỏi seed. | CI kiểm tra cấu hình đã render và khởi động thử bằng dữ liệu giả. Khi tắt thanh toán, cả API lẫn UI đều không tạo giao dịch. Có kiểm thử từ chối cấu hình demo trên production. |
| A2 · Identity + console | [Đăng ký](../saas-api-platform-backend/src/modules/identity/application/auth.service.ts) kích hoạt lời mời theo email. [Mời thành viên](../saas-api-platform-backend/src/modules/identity/application/organizations.service.ts) kích hoạt trực tiếp tài khoản đã tồn tại. Chưa thấy bước xác minh hộp thư. | Xác minh email, lời mời có hạn và dùng một lần, chấp nhận rõ ràng, bảo toàn chủ sở hữu khi mời lại. Rà soát thành viên cũ. Thêm khôi phục tài khoản, thu hồi phiên và MFA cho admin đặc quyền. | Ma trận test cho tài khoản mới/cũ, sai địa chỉ, lời mời hết hạn, thu hồi, mời lại, chấp nhận đồng thời. Chỉ chủ thể đã xác minh và được cấp quyền mới vào tổ chức. [OWASP về xác minh email](https://cheatsheetseries.owasp.org/cheatsheets/Email_Validation_and_Verification_Cheat_Sheet.html). |
| A3 · Identity + realtime | [HTTP](../saas-api-platform-backend/src/shared/auth/jwt.strategy.ts) dùng claims và deny-list. [Socket.IO](../saas-api-platform-backend/src/shared/realtime/realtime.gateway.ts) xác minh khi kết nối. Chưa thấy đồng bộ thu hồi quyền đang dùng. [Bảng quyền](../saas-api-platform-backend/src/shared/auth/permissions.ts) cấp DEVELOPER quyền ghi webhook và alert, khác [ADR 0006](adr/0006-billing-belongs-to-the-organization.md). | Chốt ma trận quyền với chủ sản phẩm. Áp dụng phiên bản phiên/quyền hoặc kiểm tra trạng thái tập trung. Khi khóa tài khoản, đổi vai trò, xóa thành viên, logout hay hết hạn, cập nhật HTTP, refresh và socket từ server. | Test hai tổ chức, hai tab và socket đang mở. Sau khi thu hồi có hiệu lực, không nhận sự kiện hay thực hiện thao tác bằng quyền cũ. Đặt mục tiêu lan truyền tối đa 5 giây, kiểm tra cả khi reconnect. [OWASP WebSocket](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html). |
| A4 · Gateway | [ProxyService](../saas-api-platform-backend/src/modules/gateway/application/proxy.service.ts) dùng API ID, path và query làm khóa cache. [Đổi policy](../saas-api-platform-backend/src/modules/gateway/infrastructure/gateway-config.repository.ts) xóa cache cấu hình. Phản hồi không đủ điều kiện kiểm tra có thể đi thẳng qua luồng stream dù bật che dữ liệu. | Mặc định chỉ cache nội dung được xác nhận có thể chia sẻ. Tôn trọng Authorization, Cache-Control và Vary theo [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111.html). Thêm phiên bản upstream/policy vào khóa. Với policy bắt buộc che dữ liệu, từ chối an toàn nếu không thể xử lý. Công bố phạm vi regex hiện có hoặc bổ sung che theo trường JSON. | Test hai người gọi có dữ liệu khác nhau, hai ngôn ngữ, đổi upstream và bật mask khi cache còn hạn. Kiểm tra nén, kích thước, stream và định dạng ngoài hỗ trợ. Không trả nội dung cũ sai phạm vi hoặc dữ liệu chưa che khi bắt buộc. |
| A5 · Nền tảng | [RedisService](../saas-api-platform-backend/src/shared/redis/redis.service.ts) có bộ nhớ dự phòng và giới hạn retry. [Limiter](../saas-api-platform-backend/src/modules/gateway/infrastructure/redis-token-bucket.limiter.ts) có bucket cục bộ. [Health](../saas-api-platform-backend/src/modules/health/health.controller.ts) vẫn trả 200 khi Redis suy giảm nếu DB tốt. | Phân loại phụ thuộc. Có thể bỏ qua cache và telemetry khi lỗi. Không dùng trạng thái phiên cục bộ để thay thế quyết định thu hồi toàn hệ thống. Chốt hành vi giới hạn khi Redis lỗi, giới hạn bộ nhớ, tự kết nối lại. Tách liveness, readiness và trạng thái công khai. | Trên staging ngắt rồi phục hồi từng dịch vụ. Chứng minh không mất hiệu lực thu hồi, quota không vượt chính sách, API phục hồi không cần can thiệp và có cảnh báo. |
| A6 · Nền tảng + QA | [CI](../.github/workflows/ci-cd.yml) và Docker dùng Node 20 ở backend, console, sample. Console khóa Angular 18.2.14. Cả hai đã hết hỗ trợ theo [Node.js](https://nodejs.org/en/about/previous-releases) và [Angular](https://angular.dev/reference/releases). | Chọn LTS còn hỗ trợ. Có thể dùng Node 22 làm bước chuyển cho Angular 18, nâng Angular lần lượt từng major tới bản còn hỗ trợ, sau đó kiểm tra đích Node 24 theo [ma trận tương thích](https://angular.dev/reference/versions). Đồng bộ CI, Dockerfile, engines, máy dev. Quét dependency, image và secret, phân loại kết quả. | Build sạch từ lockfile, test từng bước, Prisma generate/migrate, Angular production, i18n, SSR và Playwright đều đạt. Không còn rủi ro nghiêm trọng chưa xử lý hoặc chưa có quyết định chịu trách nhiệm. |
| A7 · Vận hành + dữ liệu | [Compose](../docker-compose.prod.yml) chạy chung VPS. Backend dùng tài khoản PostgreSQL postgres. Redis và Mongo dùng mạng nội bộ, chưa thấy thông tin xác thực trong stack này. [Backup](deploy-vps.md) minh họa dump hằng đêm trên cùng máy. | Tách quyền ứng dụng và migration, tách mạng theo nhu cầu, cấu hình xác thực dịch vụ, quản lý và xoay secret. Sao lưu mã hóa ngoài máy, giám sát tuổi backup. Dùng dịch vụ có PITR hoặc [base backup và WAL](https://www.postgresql.org/docs/16/continuous-archiving.html). Định nghĩa phục hồi hàng đợi, vô hiệu hóa phiên cũ và tái tạo cache. | Phục hồi trên máy sạch, so số tổ chức, quyền, hóa đơn, giao dịch và hàng đợi. Ghi thời gian và lượng mất dữ liệu thực. Mục tiêu pilot đề xuất RPO ≤ 15 phút và RTO ≤ 2 giờ. Đối soát riêng giao dịch phát sinh trong cửa sổ mất dữ liệu. |
| A8 · Phát hành + trực vận hành | [Job deploy](../.github/workflows/ci-cd.yml) lấy đầu nhánh main và build tại VPS. [Dockerfile](../saas-api-platform-backend/Dockerfile) chạy migration lúc khởi động. [Dashboard cũ](../saas-api-platform-backend/deploy/grafana/saas-prometheus-dashboard.json) có truy vấn JVM trong khi backend chạy Node.js. | Build image một lần theo SHA và digest, đưa cùng image qua staging và production. Tách bước migration, dùng mở rộng schema rồi thu gọn sau khi hết cửa sổ rollback. Thêm smoke test, kiểm tra sau deploy, log tập trung, metrics Node/HTTP/DB, cảnh báo ngoài máy và người trực. | Diễn tập deploy lỗi, rollback về digest trước mà vẫn dùng được schema. Mỗi cảnh báo thử phải tới đúng người, có liên kết hướng dẫn xử lý. Kiểm tra Angular, portal, auth, gateway, socket qua Caddy thật trên staging. |

**Điều kiện vận hành tối thiểu đi kèm A7–A8.** Quy định dữ liệu nào được ghi, ai được xem, thời hạn lưu và cách xóa. [MongoDB](../saas-api-platform-backend/src/modules/observability/telemetry/schemas/gateway-event-log.schema.ts) có TTL 30 ngày. Chưa thấy quy trình tương đương cho trace PostgreSQL và log webhook. Hạn chế IP, đường dẫn chứa định danh, nội dung phản hồi và payload trong log. Bảo vệ khóa ký webhook bằng cơ chế mã hóa có quản lý khóa. Tách dữ liệu cần lưu để đối soát khỏi telemetry. Chốt chính sách riêng tư, hỗ trợ sự cố và người có thẩm quyền phê duyệt trước khi nhận dữ liệu thật.

## 3. P0-B — Trước đơn hàng trả tiền đầu tiên

**Lý do ưu tiên** — Một yêu cầu đã trả kết quả cho khách hàng có thể thiếu trace nếu ghi thất bại. Ngược lại, trace có tổ chức nhưng yêu cầu bị từ chối vẫn có thể đi vào số đếm hóa đơn. Sau đó người dùng có thể phát hành nhiều hóa đơn tính từ cùng đầu tháng. Chữ ký và chống trùng callback chỉ bảo vệ bước ghi nhận tiền, chưa bảo đảm số tiền ban đầu chính xác.

| Mã | Hiện trạng và quyết định cần chốt | Công việc và nghiệm thu |
|---|---|---|
| B1 · Hợp đồng gói | [Portal](../saas-api-platform-portal/src/app/%5Blang%5D/pricing/page.tsx) hiển thị RPM của product. [Gateway](../saas-api-platform-backend/src/modules/gateway/application/proxy.service.ts) lấy min của key và API. [Invoice](../saas-api-platform-backend/src/modules/billing/application/invoices.service.ts) gán usage cho gói không cố định đầu tiên. | Chốt một hay nhiều gói tính usage, RPM theo tổ chức hay theo key, trial, hủy/đổi gói giữa kỳ, nợ quá hạn. Khuyến nghị pilot một gói tính usage mỗi tổ chức. Nếu bán RPM tổng, bổ sung bộ đếm tổng độc lập cho tổ chức. Thử nhiều key và API đồng thời. Portal, console, gateway và hóa đơn cùng thể hiện một quy tắc. |
| B2 · Sổ sử dụng | [Controller](../saas-api-platform-backend/src/modules/gateway/presentation/http/gateway-proxy.controller.ts) gọi recorder khi finish. [Recorder](../saas-api-platform-backend/src/modules/gateway/application/usage-recorder.service.ts) ghi trace bất đồng bộ và log khi lỗi. Invoice và [alert](../saas-api-platform-backend/src/modules/observability/application/usage-alert-evaluator.ts) đếm trace từ đầu tháng UTC. | Định nghĩa sự kiện tính phí, gồm cache hit, 4xx, 429, lỗi upstream, timeout và ngắt stream. Tách sổ sử dụng khỏi trace. Ghi bền vững theo request ID duy nhất, tổ chức, thời điểm, phiên bản gói và kết quả. Có trạng thái chưa hoàn tất và tiến trình đối soát khi lỗi. Tổng hợp theo ngày, dùng chung cho alert, báo cáo và invoice. Nghiệm thu bằng tập request có kết quả biết trước, bao gồm retry, khởi động lại và đổi tháng. Chênh lệch cuối kỳ bằng 0. |
| B3 · Chốt kỳ | [Schema Invoice](../saas-api-platform-backend/prisma/schema.prisma) có số hóa đơn duy nhất, chưa có khóa kỳ. [generateFromUsage](../saas-api-platform-backend/src/modules/billing/application/invoices.service.ts) tạo bản ghi mới mỗi lần. Báo giá có coupon, luồng phát hành hiện tính riêng. | Tách xem trước và phát hành. Đặt kỳ UTC nửa mở, khóa duy nhất theo tổ chức/kỳ/loại hóa đơn gốc, xử lý idempotent trong transaction. Chụp đơn giá, quota, mức dùng, thuế, tỷ giá, coupon, số tiền VND và dòng chi tiết. Dùng số thập phân chính xác hoặc đơn vị nhỏ nhất. Có quy trình điều chỉnh riêng. Hai tiến trình chốt cùng kỳ chỉ tạo một hóa đơn gốc, lịch sử không đổi khi sửa gói. |
| B4 · Thu tiền | [Env](../saas-api-platform-backend/src/config/env.validation.ts) có tài khoản mẫu. Compose chưa truyền trường VIETQR và tỷ giá. [Payments](../saas-api-platform-backend/src/modules/billing/application/payments.service.ts) dùng tỷ giá cấu hình khi tạo QR và khi nhận callback. Có kiểm tra chữ ký, cập nhật có điều kiện và phân biệt khoản trùng. | Xác nhận hợp đồng callback với đối tác thực tế, cấu hình ngân hàng và bí mật riêng từng môi trường. Dùng số tiền đã khóa tại B3. Chặn khởi động chế độ thu thật nếu thiếu cấu hình. Đối soát định kỳ với sao kê, phân công xử lý thiếu/thừa/trùng, hoàn tiền, giao dịch không ghép được. Nghiệm thu bằng sandbox đối tác và biên bản đối soát, không tự phát sinh giao dịch thật. |
| B5 · Webhook | [Publish](../saas-api-platform-backend/src/modules/webhooks/application/webhooks.service.ts) ghi cảnh báo khi enqueue thất bại. [Dispatcher](../saas-api-platform-backend/src/modules/webhooks/infrastructure/webhook-dispatcher.ts) tạo ID trong từng lần gửi. Retry Bull đã có, nhưng sự kiện có thể thiếu hoặc khó nhận diện là gửi lại. | Ghi outbox trong cùng giao dịch thay đổi nghiệp vụ, tạo event ID ổn định, attempt ID riêng, hàng đợi lỗi và gửi lại có audit. Tài liệu hóa cơ chế có thể gửi nhiều lần và cách nhận diện trùng. Dừng worker giữa commit và enqueue, khởi động lại và xác nhận gửi đủ, cùng event ID qua các lần thử. |

**Trình tự dữ liệu** — B1 → B2 → B3 → B4. Xây hạ tầng B5 song song với B2 và tích hợp khi hoàn thành B3–B4. Với dữ liệu cũ, phân biệt số đo có thể kiểm chứng và phần chỉ ước tính. Không truy thu tự động từ trace lịch sử. Chạy song song một kỳ giả lập đầy đủ, rồi một kỳ đối soát pilot trước khi tự động thu phí. Xác nhận yêu cầu hóa đơn và thuế theo thị trường với bộ phận chuyên môn, không mặc định PDF đang xuất đáp ứng mọi yêu cầu.

## 4. P1 và P2 — Sau khi các điều kiện phát hành đã rõ

| Ưu tiên | Phạm vi | Kết quả đo được |
|---|---|---|
| P1.1 | Kiểm kê 89 thao tác trên 74 đường dẫn [OpenAPI](../contracts/openapi.json). Có 21 thao tác khai báo trực tiếp schema 2xx. Phân loại 68 còn lại thành JSON, tệp, rỗng và ngoại lệ. Ưu tiên quyền, billing, team, trace, thông báo và báo cáo. | Mọi JSON công khai có kiểu, lỗi và ví dụ. Xác nhận response thật trong contract test. Sinh lại cả hai client, loại model trùng, kiểm tra thay đổi phá vỡ tương thích. |
| P1.2 | Đo tải thực tế, bổ sung metrics OpenTelemetry, cảnh báo dung lượng, partition hoặc tổng hợp trace theo kết quả đo. [Số tham chiếu](../loadtest/README.md) dùng autocannon, cùng máy và không chạy MongoDB. | Báo cáo theo phiên bản, phần cứng, loại request, p95/p99, tỷ lệ lỗi, backlog và chi phí mỗi triệu request. Đối chiếu telemetry với sổ sử dụng. |
| P1.3 | Hoàn thiện onboarding, mang gói đã chọn từ portal tới console, quản lý phiên, đổi key có khoảng chuyển tiếp, lịch sử thanh toán và tra cứu theo request ID. Quyết định ticket theo cá nhân hay tổ chức. Thêm cảnh báo SLA thực sự tới người trực. | Playwright kiểm tra đăng ký → xác minh → mời → cấp key → gọi → trace → xem chi phí → hỗ trợ. Có kiểm tra điện thoại, bàn phím, năm ngôn ngữ và nội dung dịch quan trọng. |
| P1.4 | Tự động hóa vòng đời dữ liệu, rà soát quyền định kỳ, diễn tập sự cố, công bố lịch bảo trì và kênh trạng thái độc lập. | Chứng minh đã xóa đúng hạn, số liệu tài chính còn đối soát được, có lịch và người sở hữu từng runbook. Trang trạng thái còn truy cập được khi VPS lỗi. |
| P2 | Nâng độ sẵn sàng khi mục tiêu dịch vụ đòi hỏi. Ưu tiên DB có dự phòng, nhiều backend, Socket.IO adapter dùng chung, kiểm tra phân phối cron và giới hạn tốc độ. Cân nhắc SSO, SCIM, SDK theo nhu cầu khách hàng. | Diễn tập mất một node, không mất sự kiện hoặc tính trùng. Chỉ tách gateway thành dịch vụ riêng nếu số đo chứng minh tranh chấp tài nguyên hoặc cần phát hành độc lập. |

Nếu cam kết phục vụ yêu cầu dự phòng khi mất cả VPS, chuyển hạng mục HA lên trước phát hành. Không sử dụng một máy duy nhất để cam kết mức sẵn sàng chưa có bằng chứng.

## 5. Lịch triển khai đề xuất

Giả định hai kỹ sư backend/full-stack, một kỹ sư frontend, QA và vận hành bán thời gian. Đây là khung lập kế hoạch, cần ước lượng lại sau tuần đầu. Lịch chưa tính thời gian chờ đối tác, kỳ đối soát thực, phê duyệt nghiệp vụ và pháp lý.

| Tuần | Nhóm công việc | Điều kiện kết thúc |
|---|---|---|
| 1 | A1, khởi tạo staging, bảo vệ bộ test, thống nhất B1, ma trận quyền và ngưỡng vận hành | Demo tách biệt, baseline test được lưu, có bảng quyết định nghiệp vụ và người duyệt |
| 2–3 | A2–A4. Khởi động A6, A7 và thiết kế sổ sử dụng | Có test hồi quy về lời mời, thu hồi, cache, PII. Có bản sao ngoài máy |
| 4–5 | Hoàn tất A5–A8, chạy diễn tập lỗi. Triển khai giới hạn B1 và bắt đầu B2 | Nếu toàn bộ A đạt, mở pilot giới hạn, tắt thu tiền. Nếu chưa đạt, tiếp tục dùng dữ liệu giả |
| 6–7 | B2, B3, outbox B5. Viết contract test cho API thay đổi | Tập dữ liệu chuẩn khớp giữa sổ, alert, báo cáo và hóa đơn. Chốt kỳ lặp không sinh trùng |
| 8–9 | B4, B5, đối soát giả lập, kiểm thử đầy đủ qua Caddy, đo tải và phục hồi lần hai | Có hồ sơ nghiệm thu đối tác, báo cáo tải, biên bản phục hồi và sai lệch đã giải quyết |
| 10–12 | Pilot theo nhóm nhỏ, P1 theo mức ảnh hưởng, đối soát song song, sửa lỗi | Quyết định mở thu phí dựa trên bằng chứng và kỳ đối soát, không tự động theo lịch |

**Nếu chỉ có một người phát triển**, làm tuần tự A1 → A2 → A3 → A4 → A5 → A6 → A7 → A8 → B1–B5. Chốt chính sách B1 ngay từ đầu. Giảm phạm vi pilot bằng một gói, một kênh thanh toán, hạn mức thấp và hỗ trợ thủ công. Giữ nguyên các điều kiện an toàn. Định lại lịch theo tốc độ thực tế sau hai tuần.

## 6. Biên bản quyết định mở bán

Các ngưỡng dưới đây là đề xuất ban đầu. Chủ sản phẩm và vận hành cần phê duyệt theo nhu cầu và ngân sách. Với mỗi mục, lưu commit, image digest, môi trường, thời điểm, kết quả và người duyệt.

- [ ] **CI và dữ liệu test** — Các job trong CI đạt trên đúng SHA. Bảo vệ [global setup](../saas-api-platform-backend/test/global-setup.ts) và [resetDatabase](../saas-api-platform-backend/test/helpers.ts) bằng DB test riêng, tài khoản giới hạn quyền và kiểm tra danh tính DB trước DROP hoặc TRUNCATE. Redis test riêng. Không dùng thông tin production.
- [ ] **Cách ly** — Ma trận HTTP, realtime, cache, export, webhook qua hai tổ chức và năm vai trò đạt. Không còn lỗi mở về truy cập sai phạm vi hoặc trả dữ liệu chưa che trái policy.
- [ ] **Tính tiền** — Số lượt và số tiền khớp dữ liệu chuẩn, bao gồm 999/1.000/1.001 và 9.999/10.000/10.001 lượt, ranh giới UTC, đổi gói, thay tỷ giá, hủy gói, callback trùng và thanh toán thừa. Không có sai lệch chưa giải thích.
- [ ] **Tải** — Chốt đỉnh dự kiến bằng RPS và phần trăm hit/miss. Chạy staging đủ PostgreSQL, Redis, Mongo, Caddy và upstream kiểm soát được. Thử 60 phút ở 1,5 lần đỉnh và 4 giờ ở tải thường. Mốc ban đầu theo [k6](../loadtest/gateway.k6.js) là p95 cache hit dưới 100 ms, qua upstream mẫu dưới 250 ms, tỷ lệ check thành công trên 99% cho từng kịch bản, thêm mục tiêu tỷ lệ lỗi ngoài dự kiến dưới 1%. Theo dõi p99, bộ nhớ, pool và backlog, tách lỗi do upstream và 429 chủ đích.
- [ ] **Phục hồi** — Đã khôi phục dữ liệu từ ngoài máy và quay lại bản ứng dụng trước. Cảnh báo thử tới người trực trong 5 phút. Có hướng dẫn tạm dừng thanh toán, tắt cache, thu hồi phiên và xử lý backlog.
- [ ] **Mở dần** — Bắt đầu với một nhóm được mời. Khi có nghi ngờ lẫn dữ liệu, ngừng luồng liên quan và kích hoạt xử lý sự cố. Khi hóa đơn lệch, dừng phát hành/thu tiền và giữ bằng chứng đối soát. Khi lỗi vượt ngưỡng, ngừng mở rộng, đánh giá rollback theo phiên bản schema. Không khôi phục đè dữ liệu tài chính đang chạy một cách tự động.

## 7. Năm việc nên đưa vào sprint đầu tiên

1. Tạo cấu hình production tách demo và khóa thanh toán thật lẫn mô phỏng cho tới khi có cấu hình được duyệt.
2. Bổ sung chốt an toàn DB test và dựng staging từ một SHA cố định. Lưu kết quả build, test và benchmark ban đầu.
3. Chốt bảng quyền, thiết kế xác minh email, lời mời và thu hồi phiên. Viết test kỳ vọng trước khi sửa luồng.
4. Đặt chính sách cache và che dữ liệu theo endpoint. Kiểm thử bằng dữ liệu tổng hợp có kết quả biết trước.
5. Chốt bằng văn bản đơn vị tính phí, giới hạn theo gói, xử lý request lỗi và kỳ hóa đơn. Tạo bộ dữ liệu chuẩn dùng xuyên suốt B1–B5.
