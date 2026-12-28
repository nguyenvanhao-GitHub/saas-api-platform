# Email và truy cập quản trị

## Luồng trên giao diện

- Ở [trang đăng nhập](http://localhost/login), chọn **Quên mật khẩu?** cạnh nhãn mật khẩu. Trang `/forgot-password` nhận email đã nhập. Người dùng có thể mở liên kết trong thư hoặc dán mã vào bước tiếp theo. Liên kết giữ mã trong phần fragment và giao diện xóa fragment sau khi đọc.
- Email phải thuộc một tài khoản **đã đăng ký và đang hoạt động** trong cơ sở dữ liệu hiện tại. Hệ thống trả cùng phản hồi khi không tìm thấy tài khoản. Địa chỉ gửi thư và tài khoản đăng nhập ứng dụng có vai trò riêng. Cấu hình gửi thư không tự tạo tài khoản hoặc cấp quyền quản trị.
- Để xác minh email, đăng nhập và mở **Hồ sơ → Xác minh email**. Nhấn gửi mã và dán mã từ thư vào ô xác nhận. Lời mời sử dụng thẻ riêng trên cùng trang, chỉ đúng người nhận đã đăng nhập mới có thể nhận.
- Mã xác minh và khôi phục có hạn 15 phút. Mã mời có hạn 24 giờ. Gửi lại tạo mã mới. Đổi mật khẩu vô hiệu hóa phiên cũ. Khi thư được gửi thật, giữ kín cả đường dẫn đặt lại và mã trong thư.

### Ảnh giao diện thử nghiệm

[Đăng nhập](images/access-login.png) · [Đăng ký](images/access-register.png) · [Quên mật khẩu](images/access-forgot.png) · [Điện thoại](images/access-mobile.png) · [Đặt lại mật khẩu](images/access-reset.png)

## Gmail trên Windows

Cách này dành cho máy phát triển. Script dưới đây chỉ biết Gmail. Để dùng máy chủ thư khác, tự ghi các biến ở mục [cấu hình máy chủ](#cấu-hình-máy-chủ-và-theo-dõi) vào `saas-api-platform-backend/.env.gmail.local`. Backend đọc tệp này cả khi chạy bằng Node lẫn trong Compose.

Chạy từ thư mục gốc khi thay đổi địa chỉ hoặc xoay mật khẩu. Cài dependency của backend trước. Mở [trang quản lý mật khẩu ứng dụng Google](https://myaccount.google.com/apppasswords), thu hồi mã từng lộ và tạo mật khẩu ứng dụng mới nếu tài khoản đủ điều kiện. [Google hướng dẫn quản lý mật khẩu ứng dụng](https://support.google.com/accounts/answer/185833?hl=vi).

~~~powershell
powershell.exe -NoProfile -STA -File .\saas-api-platform-backend\scripts\setup-gmail.ps1
~~~

Hộp thoại kiểm tra SMTP qua TLS trước khi lưu. Bước này không gửi thư. Mật khẩu được lưu dạng văn bản trong `saas-api-platform-backend/.env.gmail.local` với ACL dành cho tài khoản Windows hiện tại. Tệp đã được loại khỏi Git và ngữ cảnh build Docker. Giữ quyền đọc tệp giới hạn, không sao chép vào ticket hoặc backup không mã hóa. Không dán mật khẩu vào câu lệnh. Có thể kiểm tra lại kết nối từ thư mục backend bằng `node --env-file=.env.gmail.local scripts/verify-gmail.cjs`. [Nodemailer mô tả kết nối TLS và verify](https://nodemailer.com/smtp).

Backend development tự nạp tệp này. Khởi động lại tiến trình sau khi sửa cấu hình. Nếu dùng Compose ở root, chạy `docker compose up -d --build backend frontend nginx` khi Docker Engine sẵn sàng. Nếu chạy bằng Node, dùng cấu hình phát triển hiện có, áp migration bằng `npx prisma migrate deploy` trong backend rồi chạy `npm run start:dev`. Console chạy bằng `npm start` trong frontend. Dùng `http://localhost` qua nginx hoặc `http://localhost:4200` khi chạy Angular trực tiếp. Không chạy HTTP E2E trên database phát triển.

### Quy tắc người nhận

| Môi trường | Hành vi |
|---|---|
| test | Hộp thư trong bộ nhớ. Việc gửi thư tắt kể cả khi máy có sẵn mật khẩu. |
| development và MAIL_PROVIDER=gmail hoặc smtp | Chỉ gửi tới chính địa chỉ gửi (`GMAIL_USER` hoặc `SMTP_FROM`). Không gửi cho địa chỉ khác. |
| development và MAIL_PROVIDER=disabled | Có thể bật LOCAL_MAILBOX=true để tạo tệp thư nội bộ. Khi tắt cả hai, yêu cầu thư trả 503. |
| production | Chặn LOCAL_MAILBOX. Tệp Gmail của máy phát triển không được đưa vào image. Với gmail hoặc smtp, thư đến người nhận thật. Với disabled, không ai xác minh được email, nên tài khoản mới không thay đổi được gì và không thể có quản trị viên. Chỉ bật sau phê duyệt nhà cung cấp, hạn mức và môi trường vận hành. |

Để chuyển lại chế độ hộp thư cục bộ, đặt `MAIL_PROVIDER=disabled` trong tệp cấu hình Gmail của máy rồi khởi động lại backend. Để ngừng hoàn toàn quyền truy cập, thu hồi mật khẩu bên Google.

## Cấu hình máy chủ và theo dõi

Đưa từng biến riêng vào kho bí mật của môi trường. Không tái sử dụng thông tin Gmail thử nghiệm trên máy phát triển. Chọn một trong hai cách gửi:

| MAIL_PROVIDER | Biến cần đặt |
|---|---|
| gmail | `GMAIL_USER` và `GMAIL_APP_PASSWORD` (mật khẩu ứng dụng) |
| smtp | `SMTP_HOST`, `SMTP_PORT` (mặc định 587), `SMTP_USER`, `SMTP_PASSWORD` và `SMTP_FROM` là địa chỉ gửi mà nhà cung cấp cho phép |

Cổng 465 dùng TLS ngay từ đầu. Với mọi cổng khác, production bắt buộc máy chủ hỗ trợ STARTTLS và từ chối gửi nếu không có, để mật khẩu không bao giờ đi qua mạng dưới dạng văn bản. Hãy cấu hình SPF và DKIM cho tên miền gửi theo hướng dẫn của nhà cung cấp, nếu không thư dễ vào mục rác.

Cả hai cách đều cần `MAIL_TOKEN_SECRET` (tạo bằng `openssl rand -hex 32`) và `MAIL_CONSOLE_URL` là origin HTTPS của console, không có dấu gạch chéo cuối. Trên VPS, Compose tự đặt `MAIL_CONSOLE_URL` theo `APP_DOMAIN`. Dùng cùng khóa trên các worker. Khóa phải độc lập với JWT và các khóa thanh toán. Lưu một bản của khóa này, `ADMIN_TOTP_SECRETS` và `DATA_ENCRYPTION_KEY` bên ngoài máy chủ, vì bản sao lưu cơ sở dữ liệu không chứa chúng.

Migration `20261221000000_mail_delivery` bổ sung trạng thái gửi vào email_actions. Worker chỉ xử lý hàng đã commit. Worker lấy quyền gửi có thời hạn, gửi lại tối đa năm lần tổng cộng và không ghi địa chỉ, mã hay mật khẩu vào log. Nếu mất phản hồi từ SMTP sau khi gửi, thư có thể được giao nhiều lần với cùng mã. SMTP chấp nhận thư chưa xác nhận thư đến Inbox.

~~~sql
SELECT
  count(*) FILTER (WHERE attempts >= 5) AS failed,
  count(*) FILTER (WHERE attempts < 5 AND next_send_at < now() - interval '2 minutes') AS overdue
FROM email_actions
WHERE sent_at IS NULL AND "expiresAt" > now();
~~~

Khi có lỗi, kiểm tra kết nối, quyền tài khoản, hạn mức, đồng hồ, origin và khóa của từng worker. Sau khi sửa, yêu cầu mã mới. Không ghi nội dung thư vào log. Hàng hết hạn được dọn định kỳ. Trên VPS, [watch.mjs](deploy-vps.md#watching-the-server) kiểm tra hai hàng đợi thư mỗi phút và gửi cảnh báo. Thiết lập nó trước khi mở dịch vụ công khai.

## Đăng nhập bằng GitHub và Google

Tính năng này tùy chọn. Nút **Tiếp tục với GitHub** hoặc **Tiếp tục với Google** chỉ hiện ở trang đăng nhập và đăng ký khi backend có đủ client ID và secret của nhà cung cấp đó. Thiếu một trong hai giá trị, backend từ chối khởi động.

1. Tạo ứng dụng ở nhà cung cấp và khai báo địa chỉ callback. Địa chỉ phải khớp từng ký tự.
   - GitHub: [Settings → Developer settings → OAuth Apps → New OAuth App](https://github.com/settings/applications/new). Dán địa chỉ callback vào ô **Redirect URI**, không bật **Allow wildcard matching** và **Enable Device Flow**. Tạo riêng một ứng dụng cho máy phát triển và một cho production, để secret của production không nằm trên máy phát triển.
   - Google: [Google Auth Platform → Clients → Create client](https://console.cloud.google.com/auth/clients), loại **Web application**. Dán địa chỉ callback vào **Authorized redirect URIs**, để trống **Authorized JavaScript origins**. Ở **Audience**, chọn **External**. Google chỉ hiện secret một lần khi tạo. Thay đổi có thể mất từ 5 phút đến vài giờ mới có hiệu lực.
2. Ghi ID và secret vào đúng tệp. Không gửi secret qua chat, ticket hoặc commit.

| Cách chạy | Tệp chứa ID và secret | Callback cho GitHub |
|---|---|---|
| Docker Compose tại máy | `.env` ở thư mục gốc | `http://localhost/api/v1/auth/oauth/github/callback` |
| Backend bằng Node, console ở cổng 4200 | `saas-api-platform-backend/.env` | `http://localhost:3000/api/v1/auth/oauth/github/callback` |
| VPS | `deploy/.env.prod` | `https://<APP_DOMAIN>/api/v1/auth/oauth/github/callback` |

Với Google, thay `github` bằng `google` trong địa chỉ. Các biến là `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET`. Compose tự đặt `OAUTH_API_URL` và `OAUTH_CONSOLE_URL`. Production chỉ nhận origin HTTPS.

3. Nạp cấu hình. Tại máy, chạy `docker compose up -d backend` rồi `docker compose exec -T nginx nginx -s reload`. Trên VPS, dùng lệnh `release.mjs --apply` như ở mục [xác thực quản trị viên](#xác-thực-quản-trị-viên-nền-tảng).

### Quy tắc ghép tài khoản

| Tình huống | Kết quả |
|---|---|
| Tài khoản GitHub hoặc Google này đã từng đăng nhập | Vào đúng tài khoản cũ, kể cả khi email bên nhà cung cấp đã đổi |
| Email trùng với tài khoản **đã xác minh** | Liên kết, ghi `OAUTH_LINKED` vào nhật ký rồi đăng nhập |
| Email trùng với tài khoản **chưa xác minh** | Từ chối. Người khác có thể đã đăng ký trước bằng email đó. Đăng nhập bằng mật khẩu và xác minh email trước |
| Email chưa có tài khoản | Tạo tài khoản và tổ chức mới. Email được coi là đã xác minh |
| Nhà cung cấp không trả email đã xác minh | Từ chối |
| Tài khoản bị khóa | Từ chối |
| Quản trị viên nền tảng | Luôn từ chối, vì cách này bỏ qua mã TOTP |

Tài khoản tạo bằng cách này chưa có mật khẩu. Dùng **Quên mật khẩu?** để đặt một mật khẩu nếu cần. Hệ thống chỉ lưu tên nhà cung cấp và mã người dùng ở đó, không lưu access token. Migration `20261228000000_oauth_accounts` chỉ thêm một bảng mới.

## Email thông báo

Khi bật gửi thư, thông báo trong ứng dụng cũng được gửi qua email: hóa đơn, thanh toán, chạm ngưỡng hạn mức, ticket, chuyển quyền sở hữu, tạm ngưng tổ chức và webhook gửi thất bại. Năm loại chỉ hiện trong console: đăng ký gói, đổi gói, cảnh báo gửi thử, ticket bắt đầu được xử lý và ticket được mở lại. Thư chỉ gửi tới tài khoản đang hoạt động, đã xác minh email, theo ngôn ngữ người đó dùng ở phiên gần nhất. Nội dung phản hồi của nhân viên không nằm trong thư, chỉ có tiêu đề ticket và liên kết về console. Quy tắc người nhận theo môi trường ở bảng trên vẫn áp dụng.

Mỗi thư thử tối đa năm lần. Thông báo quá 24 giờ không gửi nữa, nên bật gửi thư lần đầu không làm khách nhận dồn thư cũ. Các thư này dùng chung hạn mức gửi trong ngày của tài khoản gửi với thư xác minh và đặt lại mật khẩu.

~~~sql
SELECT
  count(*) FILTER (WHERE email_attempts >= 5) AS failed,
  count(*) FILTER (WHERE email_attempts < 5 AND email_next_at < now() - interval '5 minutes') AS overdue
FROM notifications
WHERE emailed_at IS NULL AND email_attempts > 0 AND created_at > now() - interval '24 hours';
~~~

## Xác thực quản trị viên nền tảng

Quy tắc áp dụng cho `UserRole.ADMIN`. Vai trò ADMIN trong một tổ chức không tự cấp quyền quản trị nền tảng. Production từ chối đăng nhập quản trị nếu chưa cấp khóa TOTP. Áp dụng cùng khóa ở tất cả backend. Việc thay đổi khóa làm phiên cũ không còn hợp lệ.

1. Đối chiếu danh tính quản trị viên qua kênh nội bộ và lấy UUID người dùng từ nguồn tin cậy. Tạo khóa riêng gồm 20 byte ngẫu nhiên, biểu diễn Base32 không có dấu đệm, mỗi người một khóa. Lệnh `openssl rand 20 | base32` in ra một khóa như vậy.
2. Lưu `ADMIN_TOTP_SECRETS` trong kho bí mật dưới dạng đối tượng JSON với UUID chữ thường làm tên thuộc tính và khóa Base32 32 ký tự làm giá trị. Không dùng chung khóa, không lưu khóa trong source hay lịch sử lệnh. Trên VPS, giá trị nằm trong dấu nháy đơn của `deploy/.env.prod`, ví dụ `ADMIN_TOTP_SECRETS='{"USER_UUID":"KHÓA_BASE32"}'`. Sau khi sửa tệp, nạp lại bằng `node deploy/release.mjs --apply "$(git rev-parse HEAD)"`. Không dùng `docker compose up --build`, vì lệnh đó thay image đã duyệt bằng bản build tại máy.
3. Cấp khóa cho ứng dụng xác thực của đúng người quản trị bằng kênh an toàn. Chọn TOTP 6 chữ số, chu kỳ 30 giây, SHA-1. Đồng bộ thời gian máy chủ. Sau khi nhập mật khẩu đúng, màn hình đăng nhập yêu cầu mã. Redis chỉ chấp nhận một lần đăng nhập bằng mã của mỗi chu kỳ cho từng tài khoản. Nếu vừa đăng nhập rồi cấp lại khóa trong cùng chu kỳ, hãy dùng mã mới ở chu kỳ 30 giây kế tiếp.
4. Nếu mất thiết bị, xác minh lại danh tính theo quy trình của đơn vị vận hành, xoay khóa trong kho bí mật và nạp lại cấu hình cho toàn bộ instance bằng lệnh ở bước 2. Không hạ bảo vệ để bỏ qua bước này. Cơ chế hiện dùng cấp khóa thủ công. Khi mất thiết bị, ghi nhận người duyệt, thời điểm và UUID. Xác minh phiên cũ bị từ chối ở cả API và luồng làm mới, sau đó kiểm tra đăng nhập bằng thiết bị mới. Không lưu mã, khóa hoặc token trong biên bản. Cần diễn tập với người phụ trách thật trên staging trước khi phát hành.
5. Ở production, cần xác minh email để thực hiện các quyền ghi nghiệp vụ được kiểm tra qua PermissionsGuard và các route giới hạn theo vai trò. Người dùng mới có thể mở hồ sơ để nhận mã. Không thu tiền hoặc sử dụng dữ liệu thật trước khi đạt [các điều kiện phát hành](PRODUCTION_READINESS.md).

## Cấp và thu hồi quyền quản trị viên nền tảng

Chỉ người vận hành được phê duyệt mới chạy lệnh này. Kiểm tra đúng môi trường và đối chiếu danh tính người dùng đã đăng ký, đang hoạt động, đã xác minh email. Ghi nhận yêu cầu thay đổi. Cấp TOTP riêng cho UUID tương ứng và nạp cấu hình vào tất cả backend. Lệnh chạy bên trong container backend. Trên VPS, từ thư mục dự án, lấy UUID theo email rồi thay USER_UUID bằng UUID đã kiểm tra.

~~~sh
production() { docker compose -f docker-compose.prod.yml --env-file deploy/.env.prod "$@"; }
production exec postgres psql -U postgres -d saas_api_platform -c "SELECT id, email, verified_at FROM users WHERE email = 'ten@example.com'"
production exec backend node dist/operations/admin-access.js first USER_UUID --check
production exec backend node dist/operations/admin-access.js first USER_UUID --apply
~~~

Chỉ chạy lệnh có `--apply` khi kiểm tra trả về **eligible** và đã duyệt thay đổi. Lệnh cập nhật quyền, tăng phiên bản phiên và ghi FIRST_ADMIN_PROVISIONED trong cùng giao dịch. Đăng nhập lại bằng TOTP và kiểm tra nhật ký. Nếu đã có quản trị viên, kể cả tài khoản bị khóa, `first` từ chối.

Nên có ít nhất hai quản trị viên để không mất quyền điều hành khi một người vắng mặt. Thêm người thứ hai bằng `add` với cùng điều kiện (đã xác minh email, đã cấp TOTP riêng), thu hồi bằng `remove`. Cả hai cũng chạy `--check` trước, tăng phiên bản phiên và ghi `ADMIN_GRANTED` hoặc `ADMIN_REVOKED`. Công cụ không bao giờ thu hồi quản trị viên đang hoạt động cuối cùng. Sau khi thu hồi, xóa khóa của người đó khỏi `ADMIN_TOTP_SECRETS`.

~~~sh
production exec backend node dist/operations/admin-access.js add USER_UUID --check
production exec backend node dist/operations/admin-access.js remove USER_UUID --check
~~~

Khi mất thiết bị, khôi phục qua quy trình xác minh và xoay TOTP ở trên. Không dùng seed hoặc xóa tài khoản để cấp lại quyền. Chưa cấp quản trị viên trên máy người dùng.
