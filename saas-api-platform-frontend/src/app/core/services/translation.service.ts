import { Injectable, signal } from '@angular/core';

export type Language = 'vi' | 'en';

@Injectable({
  providedIn: 'root',
})
export class TranslationService {
  public currentLang = signal<Language>(this.getStoredLang());

  private translations: Record<Language, Record<string, string>> = {
    vi: {
      // Common & Layout
      'app.title': 'SaaS Developer API',
      'app.subtitle': 'Nền Tảng Quản Lý API & Subscription Metered Billing',
      'nav.section_core': 'Cổng Developer Chính',
      'nav.section_billing': 'Thanh Toán & Hạn Mức',
      'nav.section_tools': 'Công Cụ',
      'nav.section_observability': 'Giám Sát & Vận Hành',
      'nav.section_admin': 'Quản Trị Hệ Thống Enterprise',
      'nav.developer_portal': 'Developer Portal',
      'nav.admin_management': 'Quản Trị Hệ Thống',
      'nav.dashboard': 'Dashboard',
      'nav.marketplace': 'Gói API Marketplace',
      'nav.playground': 'API Playground',
      'nav.webhooks': 'Webhooks Dispatcher',
      'nav.invoices': 'Hóa Đơn & Thanh Toán',
      'nav.docs_explorer': 'Tài liệu developer ↗',
      'nav.profile': 'Tài Khoản',
      'nav.admin_dashboard': 'Admin Dashboard',
      'nav.admin_users': 'Quản Trị Users',
      'nav.admin_products': 'Quản Lý Gói API',
      'nav.admin_coupons': 'Quản Lý Mã Giảm Giá',
      'nav.admin_audit': 'Nhật Ký An Ninh (Audit)',
      'status.operational': 'API Gateway: Hoạt động ổn định',
      'status.degraded': 'API Gateway: Một số dịch vụ suy giảm',
      'status.outage': 'API Gateway: Đang có sự cố',
      'status.unknown': 'API Gateway: Đang kiểm tra…',
      'btn.docs': 'Tài Liệu API Swagger',
      'btn.logout': 'Đăng xuất',
      'btn.refresh': 'Làm Mới Số Liệu',
      'btn.open_playground': 'Mở API Playground',
      'btn.copy': 'Sao chép',
      'btn.copied': 'Đã chép!',
      'btn.rotate_key': '🔄 Xoay Vòng API Key Mới',
      'btn.save': 'Lưu Thay Đổi',
      'btn.cancel': 'Hủy',
      'btn.close': 'Đóng',

      // Notifications
      'notif.title': 'Thông Báo Hệ Thống',
      'notif.new': 'mới',
      'notif.mark_all_read': 'Đọc tất cả',
      'notif.empty': 'Không có thông báo mới nào',

      // Pagination
      'page.showing': 'Hiển thị',
      'page.of': 'trên tổng số',
      'page.records': 'bản ghi',
      'page.prev': 'Trang trước',
      'page.next': 'Trang sau',
      'page.per_page': '/ trang',

      // Dashboard
      'dashboard.welcome': 'Xin chào',
      'dashboard.subtitle':
        'Tổng quan hoạt động API, hạn mức Rate Limit và gói dịch vụ đang kích hoạt',
      'dashboard.api_key_title': 'SECRET API KEY (PRODUCTION)',
      'dashboard.stat_total_requests': 'Tổng Request Đã Dùng',
      'dashboard.stat_requests_min': 'Lưu Lượng Phút Hiện Tại',
      'dashboard.stat_remaining': 'Hạn Mức Còn Lại',
      'dashboard.stat_spent': 'Chi Phí Đã Trả',
      'dashboard.active_subs': 'Gói Dịch Vụ Đang Kích Hoạt',
      'dashboard.recent_invoices': 'Hóa Đơn Gần Đây',
      'dashboard.no_subs': 'Bạn chưa đăng ký gói API nào.',
      'dashboard.no_invoices': 'Chưa có hóa đơn nào được phát hành.',
      'dashboard.explore_more': 'Khám phá gói khác →',

      // Marketplace
      'market.title': 'Gói Dịch Vụ API Marketplace',
      'market.subtitle':
        'Lựa chọn gói dịch vụ phù hợp với quy mô dự án và nhu cầu lưu lượng của bạn',
      'market.coupon_title': 'Bạn có mã giảm giá (Promo Code)?',
      'market.coupon_hint': 'Nhập mã WELCOME50 để được giảm ngay 50%!',
      'market.apply': 'Áp Dụng',
      'market.subscribe': 'Đăng Ký Gói Này',
      'market.active_now': '✓ Đang Sử Dụng',
      'market.popular': 'Khuyên Dùng (Popular)',

      // Playground
      'play.title': 'SaaS API Gateway Playground',
      'play.subtitle': 'Trình kiểm thử gọi API trực tiếp có tích hợp Redis Rate Limit & Telemetry',
      'play.catalog_title': 'Danh Mục 10 Dịch Vụ API Thương Mại Thực Tế:',
      'play.cat_all': 'Tất Cả (10)',
      'play.cat_business': '🏢 Doanh Nghiệp',
      'play.cat_ai': '🤖 Trí Tuệ AI',
      'play.cat_finance': '📈 Tài Chính',
      'play.cat_transport': '🚗 Giao Thông',
      'play.cat_telecom': '📲 Viễn Thông',
      'play.req_config': 'Cấu Hình Request',
      'play.burst_title': 'Kiểm thử Rate Limit (> 60 req/phút):',
      'play.burst_hint': 'Nhấn nút bên dưới để bắn liên tục 10 request mô phỏng lưu lượng cao.',
      'play.burst_btn': '⚡ Gửi 10 Request Cùng Lúc (Stress Test)',
      'play.send_btn': 'Gửi Request Đến Gateway',
      'play.console_title': 'Kết Quả Phản Hồi (Console)',
      'play.snippet_title': 'Trình Tạo Mã Nguồn Tích Hợp (Code Snippets)',
      'play.snippet_sub': 'Copy & Paste đoạn mã sẵn sàng chạy trên các ngôn ngữ phổ biến',
      'play.copy_snippet': 'Sao Chép Mã',

      // Webhooks
      'wh.secret_label': 'Secret ký HMAC:',
      'wh.rotate_btn': 'Đổi secret',
      'wh.rotate_confirm':
        'Đổi secret ký của endpoint này? Secret cũ hết hiệu lực ngay, hãy cập nhật bên nhận.',
      'wh.secret_once_title': 'Lưu secret ký ngay bây giờ',
      'wh.secret_once_hint':
        'Đây là lần duy nhất secret được hiển thị. Bên nhận dùng nó để kiểm tra header X-Webhook-Signature.',
      'wh.secret_saved_btn': 'Tôi đã lưu secret',
      'btn.delete': 'Xóa',
      'wh.title': 'Developer Webhooks Dispatcher',
      'wh.subtitle': 'Đăng ký Endpoint nhận bản tin sự kiện có ký bảo mật HMAC-SHA256',
      'wh.register_btn': '+ Đăng Ký Endpoint Mới',
      'wh.ping_btn': '⚡ Gửi Ping Test',
      'wh.logs_btn': 'Xem Logs',

      // Invoices & Payment
      'inv.title': 'Hóa Đơn & Lịch Sử Thanh Toán',
      'inv.subtitle': 'Tra cứu hóa đơn, thanh toán bằng VietQR và tải hóa đơn PDF',
      'inv.auto_btn': '⚡ Tự Động Kết Toán Hóa Đơn Ngay',
      'inv.th_number': 'Mã Hóa Đơn',
      'inv.th_date': 'Ngày Tạo',
      'inv.th_amount': 'Số Tiền (USD)',
      'inv.th_status': 'Trạng Thái',
      'inv.th_actions': 'Thao Tác',
      'inv.pay_btn': '💳 Thanh Toán',
      'inv.pay_vietqr': '🏦 VietQR',
      'inv.pay_card': '💳 Thẻ Quốc Tế',
      'inv.pdf_btn': '📄 Tải PDF',
      'inv.vietqr_title': 'Chuyển Khoản Ngân Hàng VietQR',
      'inv.vietqr_sub': 'Tự động gạch nợ hóa đơn 24/7',
      'inv.bank_name': 'Ngân hàng:',
      'inv.bank_account': 'Số tài khoản:',
      'inv.bank_holder': 'Chủ tài khoản:',
      'inv.bank_amount': 'Số tiền thanh toán:',
      'inv.bank_memo': 'Nội dung chuyển khoản (Bắt buộc):',
      'inv.bank_confirmed_btn': 'Giả lập ngân hàng xác nhận (sandbox)',
      'inv.card_title': 'Thanh Toán Thẻ Quốc Tế',
      'inv.card_sub': 'Hỗ trợ Visa, Mastercard, AMEX qua Stripe Gateway',
      'inv.card_number': 'Số Thẻ (Card Number)',
      'inv.card_holder': 'Tên In Trên Thẻ (Cardholder Name)',
      'inv.card_expiry': 'Ngày Hết Hạn (MM/YY)',
      'inv.card_cvc': 'Mã Bảo Mật (CVC / CVV)',
      'inv.card_pay_now': 'Thanh Toán Ngay',
      'inv.card_processing': 'Đang xác thực Stripe...',

      // Docs Explorer
      'docs.title': 'API Documentation & Swagger Explorer',
      'docs.subtitle':
        'Tài liệu tương tác, cấu trúc Request/Response và tích hợp hệ thống API Gateway',
      'docs.open_swagger': 'Mở Swagger UI Gốc',
      'docs.all': 'Tất Cả',
      'docs.collapse': '▲ Thu gọn',
      'docs.details': '▼ Chi tiết',
      'docs.req_headers': 'Request Headers',
      'docs.req_body': 'Request Body (JSON)',
      'docs.res_sample': 'Response Sample (HTTP 200 OK)',
      'docs.copy_json': 'Sao Chép JSON',
      'docs.test_playground': 'Kiểm thử trên API Playground',
      'docs.auth_required': '🔒 Auth Required',
      'docs.public': '🌐 Public',
      'docs.required': 'Bắt buộc',
      'docs.optional': 'Tùy chọn',

      // Profile
      'profile.title': 'Hồ Sơ & Bảo Mật Tài Khoản',
      'profile.subtitle': 'Cập nhật thông tin cá nhân và đổi mật khẩu',
      'profile.info_title': 'Thông Tin Tài Khoản',
      'profile.pass_title': 'Đổi Mật Khẩu',
      'profile.current_pass': 'Mật Khẩu Hiện Tại',
      'profile.new_pass': 'Mật Khẩu Mới',

      // Auth
      'auth.login_title': 'Đăng Nhập Tài Khoản',
      'auth.login_sub': 'Nhập email và mật khẩu của bạn để truy cập Developer Portal',
      'auth.btn_login': 'Đăng Nhập Ngay',
      'auth.or_continue_with': 'Hoặc tiếp tục với',
      'auth.or_register_with': 'Hoặc đăng ký nhanh bằng',
      'auth.demo_hint': 'Tài khoản demo mẫu (Click để điền nhanh):',
      'auth.no_account': 'Chưa có tài khoản?',
      'auth.reg_link': 'Đăng ký Developer miễn phí',
      'auth.register_title': 'Đăng Ký Tài Khoản Developer',
      'auth.register_sub': 'Tạo tài khoản để nhận ngay API Key sk_live_ miễn phí',
      'auth.full_name': 'Họ & Tên',
      'auth.password': 'Mật Khẩu',
      'auth.btn_register': 'Tạo Tài Khoản & Nhận API Key',
      'auth.have_account': 'Đã có tài khoản?',
      'auth.login_link': 'Đăng nhập tại đây',

      // Admin Management
      'admin.users_title': 'Quản Trị Danh Sách Users',
      'admin.users_sub': 'Danh sách toàn bộ tài khoản Developer và Admin trong hệ thống',
      'admin.audit_title': 'Nhật Ký An Ninh & Kiểm Toán (Audit Logs)',
      'admin.audit_sub': 'Truy vết thời gian thực mọi hành động quan trọng trong hệ thống SaaS',
      'admin.th_name': 'Họ & Tên',
      'admin.th_email': 'Email',
      'admin.th_role': 'Vai Trò',
      'admin.th_apikey': 'API Key',
      'admin.th_status': 'Trạng Thái',
      'admin.th_created': 'Ngày Tạo',
      'admin.th_time': 'Thời Gian',
      'admin.th_account': 'Tài Khoản',
      'admin.th_action': 'Hành Động',
      'admin.th_target': 'Đối Tượng',
      'admin.th_ip': 'Client IP',
      'admin.th_detail': 'Chi Tiết',
      'admin.no_logs': 'Chưa có bản ghi nhật ký nào.',

      // Nav extra
      'nav.status': 'Trạng Thái Hệ Thống',

      // Multi API Keys
      'keys.title': 'Quản Lý Multi-API Keys',
      'keys.subtitle':
        'Tạo nhiều API Key phân quyền theo Scopes, giới hạn IP Whitelist và Rate Limit tùy chỉnh',
      'keys.create_btn': '+ Tạo API Key Mới',
      'keys.th_name': 'Tên Khóa',
      'keys.th_key': 'API Key',
      'keys.th_scopes': 'Phân Quyền (Scopes)',
      'keys.th_ip_whitelist': 'IP Whitelist',
      'keys.th_rate_limit': 'Rate Limit / Phút',
      'keys.th_status': 'Trạng Thái',
      'keys.th_actions': 'Thao Tác',
      'keys.modal_create_title': 'Tạo API Key Mới',
      'keys.modal_create_sub': 'Cấu hình phân quyền và giới hạn an ninh cho khóa',
      'keys.field_name': 'Tên Khóa (Ví dụ: Production Backend, Mobile App)',
      'keys.field_scopes': 'Quyền Hạn (Scopes)',
      'keys.field_ip_whitelist': 'Giới Hạn IP Whitelist (Tùy chọn, cách nhau bằng dấu phẩy)',
      'keys.field_rate_limit': 'Tùy Chỉnh Hạn Mức Tối Đa (Req / Phút)',
      'keys.field_expires_at': 'Thời Hạn Hết Hạn (Tùy chọn)',
      'keys.btn_create': 'Khởi Tạo Key',
      'keys.empty': 'Chưa có API Key tùy chỉnh nào được tạo.',
      'keys.all_ips': 'Mọi IP',
      'keys.active': 'Đang Bật',
      'keys.revoked': 'Đã Khóa',
      'keys.confirm_revoke': 'Bạn có chắc chắn muốn vô hiệu hóa khóa này?',
      'keys.created_alert': 'API Key mới của bạn đã sẵn sàng! Hãy sao chép và lưu trữ an toàn.',

      // Invoices CSV
      'inv.export_csv': '📥 Xuất Báo Cáo CSV',

      // Webhook Inspector
      'wh.inspect_logs': 'Lịch Sử Gửi (Delivery Logs)',
      'wh.logs_modal_title': 'Nhật Ký Dispatch Webhook',
      'wh.th_event': 'Sự Kiện',
      'wh.th_http_status': 'HTTP Code',
      'wh.th_latency': 'Độ Trễ',
      'wh.th_status': 'Trạng Thái',
      'wh.th_retry': 'Lần Thử',
      'wh.th_time': 'Thời Điểm',
      'wh.th_payload': 'Payload',
      'wh.th_response': 'Phản Hồi',
      'wh.no_logs': 'Chưa có bản ghi gửi webhook nào.',

      // System Status Page
      'status_page.all_operational_desc':
        'Kết quả kiểm tra thật tới cơ sở dữ liệu, Redis, MongoDB và gateway',
      'status_page.avg_latency': 'Độ trễ kiểm tra trung bình',
      'status_page.global_edge': 'Thời gian các health check phản hồi',
      'status_page.active_services': 'Dịch vụ hoạt động',
      'status_page.fully_monitored': 'Trên tổng số dịch vụ được kiểm tra',
      'status_page.service_status_breakdown': 'Trạng thái từng dịch vụ',
      'status_page.powered_by': 'Dữ liệu từ GET /api/v1/public/status',
      'status_page.auto_refreshed': 'Tự động cập nhật mỗi 30 giây',
      'profile.status': 'Trạng thái',
      'profile.active_status': 'Đang hoạt động',
      'profile.joined_date': 'Ngày tham gia',
      'profile.registered_email': 'Email đăng ký',
      'profile.full_name': 'Họ và tên',
      'profile.confirm_pass': 'Nhập lại mật khẩu mới',
      'profile.change_pass_btn': 'Đổi mật khẩu',
      'status_page.title': 'Trạng Thái Hệ Thống SaaS',
      'status_page.subtitle':
        'Trạng thái thời gian thực của API Gateway và các thành phần phụ thuộc',
      'status_page.all_operational': 'Tất cả các dịch vụ đang hoạt động bình thường',
      'status_page.degraded': 'Một số dịch vụ đang bị suy giảm hiệu năng',
      'status_page.system_metrics': 'Chỉ Số Thời Gian Thực',
      'status_page.overall_uptime': 'Thời gian chạy',
      'status_page.gateway_latency': 'Độ Trễ Trung Bình',
      'status_page.active_nodes': 'Số Cụm Gateway Active',
      'status_page.services_title': 'Trạng Thái Các Phân Hệ & Dịch Vụ API',
      'status_page.uptime_history': 'Lịch Sử Hoạt Động (90 Ngày Qua)',
      'status_page.latency': 'Độ trễ',
      'status_page.operational': 'Hoạt Động Tốt',
      'status_page.degraded_status': 'Chậm',
      'status_page.down': 'Mất Kết Nối',
      'status_page.90_days_ago': '90 ngày trước',
      'status_page.today': 'Hôm nay',
      'status_page.100_uptime': '100% Uptime',
      'status_page.auto_refresh': 'Tự động cập nhật mỗi 30s',
      'status_page.back_to_portal': 'Về Developer Portal',

      // Nav Tier 2
      'nav.alerts': 'Cảnh Báo Hạn Mức',
      'nav.teams': 'Team Workspace',

      // Usage Alerts
      'alerts.title': 'Cảnh Báo Hạn Mức Tự Động (Usage Alerts & Quotas)',
      'alerts.subtitle':
        'Hệ thống kiểm tra 5 phút một lần và báo trong ứng dụng khi tổ chức đã dùng tới ngưỡng % số request miễn phí của tháng (gói theo lượt hoặc bậc thang). Mỗi quy tắc báo tối đa một lần mỗi tháng.',
      'alerts.create_btn': '+ Thiết Lập Cảnh Báo',
      'alerts.field_threshold': 'Ngưỡng Kích Hoạt Cảnh Báo (% Quota)',
      'alerts.field_channel': 'Kênh Gửi Thông Báo',
      'alerts.empty': 'Chưa có quy tắc cảnh báo nào được cấu hình.',

      // Teams Workspace
      'teams.title': 'Quản Lý Nhóm & Tổ Chức (Team Workspace)',
      'teams.subtitle':
        'Mời các thành viên trong nhóm, phân quyền vai trò Admin, Developer, Viewer',
      'teams.invite_btn': '+ Mời Thành Viên Mới',
      'teams.field_email': 'Địa Chỉ Email Thành Viên',
      'teams.field_role': 'Vai Trò (Role)',
      'teams.btn_send_invite': 'Gửi Lời Mời',
      'teams.th_member': 'Thành Viên',
      'teams.th_role': 'Vai Trò',
      'teams.th_status': 'Trạng Thái',
      'teams.th_joined': 'Ngày Tham Gia',
      'teams.th_actions': 'Thao Tác',

      // Tier 3 Nav
      'nav.mock_apis': 'Mock API Engine',
      'nav.ai_copilot': 'AI API Copilot',
      'nav.admin_firewall': 'Tường Lửa IP (Firewall)',

      // Tier 3 Mock APIs
      'mock.title': 'Dynamic Custom Mock API Engine',
      'mock.subtitle':
        'Tự tạo API ảo không cần viết code, hỗ trợ biến động và gọi thực tế qua Gateway',
      'mock.create_btn': '+ Tạo Mock API Mới',
      'mock.field_name': 'Tên Endpoint Mock',
      'mock.field_path': 'Đường Dẫn Path (VD: /orders/recent)',
      'mock.empty': 'Chưa có Mock API nào được tạo. Nhấn nút tạo mới để bắt đầu!',

      // Tier 3 AI Copilot
      'copilot.title': 'AI-Powered API Copilot',
      'copilot.subtitle':
        'Trợ lý AI phân tích tài liệu API, sinh mã nguồn đa ngôn ngữ và giải thích mã lỗi',
      'copilot.starters_title': 'Bắt Đầu Với Các Câu Hỏi Mẫu',
      'copilot.starters_sub':
        'Bấm vào câu hỏi gợi ý bên dưới hoặc nhập câu hỏi bất kỳ để trò chuyện cùng AI Copilot',

      // Tier 3 IP Firewall
      'firewall.title': 'Tường Lửa Gateway & Quản Trị IP CIDR',
      'firewall.subtitle':
        'Quản lý danh sách IP Blacklist / Whitelist theo chuẩn mạng CIDR và ngăn chặn tấn công',
      'firewall.create_btn': '+ Thêm Quy Tắc Tường Lửa',
      'firewall.empty': 'Chưa có quy tắc tường lửa nào được thiết lập.',

      // Tier 4, 5, 6 Enterprise
      'nav.sdk': 'Client SDK Generator',
      'nav.tracing': 'Distributed Tracing',
      'nav.replay': 'Traffic Shadow Replay',
      'nav.compliance': 'GDPR & Privacy Export',
      'nav.policies': 'Endpoint Traffic Policies',
      'nav.sla': 'SLA Probes & Uptime',
      'nav.live_logs': 'Real-time Live Logs',

      'sdk.title': 'Bộ Sinh Mã Client SDK Tự Động',
      'sdk.subtitle':
        'Tự động tạo mã nguồn SDK chuẩn hóa cho Python, TypeScript, Java và cURL từ tài liệu API',
      'sdk.download_zip': 'Tải Gói SDK ZIP',

      'tracing.title': 'Distributed Request Tracing',
      'tracing.subtitle': 'Thời gian của từng request qua gateway, chia theo các bước xử lý',
      'tracing.recent_traces': 'Danh Sách Traces Gần Đây',
      'tracing.select_trace_prompt':
        'Chọn một trace trong danh sách để xem chi tiết biểu đồ độ trễ thác nước',

      'replay.title': 'API Traffic Shadowing & Replay',
      'replay.subtitle':
        'Ghi nhận và mô phỏng bắn lại traffic thật vào môi trường Staging/Canary để kiểm thử tải',
      'replay.new_job': '+ Tạo Job Replay Mới',
      'replay.job_name': 'Tên Job Kiểm Thử',
      'replay.target_url': 'Endpoint Môi Trường Mục Tiêu',
      'replay.total_reqs': 'Tổng Requests',
      'replay.success_rate': 'Thành Công / Lỗi',
      'replay.status': 'Trạng Thái',
      'replay.create_title': 'Khởi Tạo Job Shadow Traffic Replay',
      'replay.start_replay': 'Bắt Đầu Chạy Replay',

      'compliance.title': 'GDPR Compliance & Quản Trị Quyền Riêng Tư',
      'compliance.subtitle':
        'Xuất báo cáo dữ liệu cá nhân theo chuẩn GDPR Article 20 và thực hiện quyền yêu cầu xóa dữ liệu Article 17',
      'compliance.export_title': 'Xuất Trọn Gói Dữ Liệu Cá Nhân (Data Portability)',
      'compliance.export_desc':
        'Tải về toàn bộ hồ sơ cá nhân, API keys đã cấp, lịch sử giao dịch và nhật ký đồng thuận dưới dạng JSON.',
      'compliance.download_json': 'Tải Dữ Liệu GDPR (JSON)',
      'compliance.delete_title': 'Yêu Cầu Xóa Dữ Liệu & Hủy Tài Khoản (Right to Erasure)',
      'compliance.delete_desc':
        'Gửi yêu cầu ẩn danh hóa và xóa vĩnh viễn thông tin cá nhân theo chuẩn GDPR Article 17.',
      'compliance.submit_deletion_req': 'Gửi Yêu Cầu Hủy Dữ Liệu',

      'policy.title': 'Chính Sách Điều Phối Traffic & Rate Limit Từng Endpoint',
      'policy.subtitle':
        'Cài đặt giới hạn tốc độ linh hoạt, xác thực JSON Schema và tự động che giấu dữ liệu PII cho từng URL',
      'policy.add_policy': '+ Thêm Chính Sách Endpoint',
      'policy.path': 'Đường Dẫn Endpoint',
      'policy.method': 'Phương Thức',
      'policy.rate_limit': 'Rate Limit',
      'policy.burst': 'Burst Capacity',
      'policy.pii_mask': 'Che Giấu PII',
      'policy.status': 'Trạng Thái',
      'policy.create_title': 'Thiết Lập Chính Sách Endpoint Mới',
      'policy.enable_pii': 'Kích hoạt che giấu thông tin nhạy cảm (Email, Thẻ TD)',

      'sla.title': 'Giám Sát SLA Uptime & Probes Định Kỳ',
      'sla.subtitle':
        'Hệ thống Synthetic Health Probes tự động đo thời gian phản hồi và tính toán cam kết SLA 99.99%',
      'sla.add_probe': '+ Thêm Probe Giám Sát',
      'sla.probe_name': 'Tên Dịch Vụ Probe',
      'sla.target_url': 'URL Kiểm Tra Sức Khỏe',
      'sla.create_title': 'Thêm Synthetic Probe Mới',

      'logs.title': 'Real-time Live Gateway Log Stream',
      'logs.subtitle':
        'Theo dõi trực tiếp dòng log request và response đi qua API Gateway theo thời gian thực',
      'logs.streaming_active': 'Đang Stream Trực Tiếp',
      'logs.streaming_paused': 'Đang Tạm Dừng Stream',
      'logs.clear_terminal': 'Xóa Màn Hình',
    },
    en: {
      // Common & Layout
      'app.title': 'SaaS Developer API',
      'app.subtitle': 'API Management & Subscription Metered Billing Platform',
      'nav.section_core': 'Core Developer Portal',
      'nav.section_billing': 'Billing & Usage Quotas',
      'nav.section_tools': 'Developer Tools',
      'nav.section_observability': 'Observability & Traffic',
      'nav.section_admin': 'Enterprise Administration',
      'nav.developer_portal': 'Developer Portal',
      'nav.admin_management': 'Admin Management',
      'nav.dashboard': 'Dashboard',
      'nav.marketplace': 'API Marketplace',
      'nav.playground': 'API Playground',
      'nav.webhooks': 'Webhooks Dispatcher',
      'nav.invoices': 'Billing & Invoices',
      'nav.docs_explorer': 'Developer docs ↗',
      'nav.profile': 'Account',
      'nav.admin_dashboard': 'Admin Dashboard',
      'nav.admin_users': 'User Management',
      'nav.admin_products': 'API Catalog Manager',
      'nav.admin_coupons': 'Promo Codes & Coupons',
      'nav.admin_audit': 'Security Audit Logs',
      'status.operational': 'API Gateway: Operational',
      'status.degraded': 'API Gateway: Degraded performance',
      'status.outage': 'API Gateway: Major outage',
      'status.unknown': 'API Gateway: Checking…',
      'btn.docs': 'Swagger OpenAPI Docs',
      'btn.logout': 'Logout',
      'btn.refresh': 'Refresh Data',
      'btn.open_playground': 'Open API Playground',
      'btn.copy': 'Copy',
      'btn.copied': 'Copied!',
      'btn.rotate_key': '🔄 Rotate New API Key',
      'btn.save': 'Save Changes',
      'btn.cancel': 'Cancel',
      'btn.close': 'Close',

      // Notifications
      'notif.title': 'System Notifications',
      'notif.new': 'new',
      'notif.mark_all_read': 'Mark all as read',
      'notif.empty': 'No new notifications',

      // Pagination
      'page.showing': 'Showing',
      'page.of': 'of',
      'page.records': 'records',
      'page.prev': 'Previous',
      'page.next': 'Next',
      'page.per_page': '/ page',

      // Dashboard
      'dashboard.welcome': 'Welcome back',
      'dashboard.subtitle':
        'Overview of API activity, real-time Rate Limits, and active subscriptions',
      'dashboard.api_key_title': 'SECRET API KEY (PRODUCTION)',
      'dashboard.stat_total_requests': 'Total Requests Consumed',
      'dashboard.stat_requests_min': 'Current Minute Traffic',
      'dashboard.stat_remaining': 'Remaining Quota',
      'dashboard.stat_spent': 'Total Amount Paid',
      'dashboard.active_subs': 'Active API Subscriptions',
      'dashboard.recent_invoices': 'Recent Invoices',
      'dashboard.no_subs': 'No active subscriptions found.',
      'dashboard.no_invoices': 'No invoices generated yet.',
      'dashboard.explore_more': 'Explore Plans →',

      // Marketplace
      'market.title': 'API Products Marketplace',
      'market.subtitle':
        'Choose the ideal API subscription plan tailored for your project and scaling needs',
      'market.coupon_title': 'Have a Promo Code?',
      'market.coupon_hint': 'Enter WELCOME50 to get an instant 50% discount!',
      'market.apply': 'Apply',
      'market.subscribe': 'Subscribe to Plan',
      'market.active_now': '✓ Active Plan',
      'market.popular': 'Recommended (Popular)',

      // Playground
      'play.title': 'SaaS API Gateway Playground',
      'play.subtitle':
        'Live interactive API caller with integrated Redis Rate Limiting & Telemetry',
      'play.catalog_title': 'Catalog of 10 Real Commercial API Services:',
      'play.cat_all': 'All (10)',
      'play.cat_business': '🏢 Enterprise',
      'play.cat_ai': '🤖 Artificial Intelligence',
      'play.cat_finance': '📈 Finance',
      'play.cat_transport': '🚗 Transportation',
      'play.cat_telecom': '📲 Telecom',
      'play.req_config': 'Request Configuration',
      'play.burst_title': 'Rate Limit Stress Test (> 60 req/min):',
      'play.burst_hint':
        'Click below to fire 10 concurrent requests to test traffic spike handling.',
      'play.burst_btn': '⚡ Send 10 Burst Requests (Stress Test)',
      'play.send_btn': 'Send Request to Gateway',
      'play.console_title': 'Response Console',
      'play.snippet_title': 'Integrated Code Snippets Generator',
      'play.snippet_sub': 'Copy & paste production-ready snippets in your preferred language',
      'play.copy_snippet': 'Copy Snippet',

      // Webhooks
      'wh.secret_label': 'HMAC signing secret:',
      'wh.rotate_btn': 'Rotate secret',
      'wh.rotate_confirm':
        'Rotate the signing secret of this endpoint? The old secret stops working at once; update the receiver.',
      'wh.secret_once_title': 'Save the signing secret now',
      'wh.secret_once_hint':
        'This is the only time the secret is shown. The receiver uses it to verify the X-Webhook-Signature header.',
      'wh.secret_saved_btn': 'I have saved the secret',
      'btn.delete': 'Delete',
      'wh.title': 'Developer Webhooks Dispatcher',
      'wh.subtitle': 'Register event endpoints with HMAC-SHA256 cryptographic payload verification',
      'wh.register_btn': '+ Register New Endpoint',
      'wh.ping_btn': '⚡ Send Ping Test',
      'wh.logs_btn': 'View Logs',

      // Invoices & Payment
      'inv.title': 'Invoices & Billing History',
      'inv.subtitle': 'Look up invoices, pay with VietQR and download PDF invoices',
      'inv.auto_btn': '⚡ Settle Monthly Usage Now',
      'inv.th_number': 'Invoice #',
      'inv.th_date': 'Issue Date',
      'inv.th_amount': 'Amount (USD)',
      'inv.th_status': 'Status',
      'inv.th_actions': 'Actions',
      'inv.pay_btn': '💳 Pay Invoice',
      'inv.pay_vietqr': '🏦 VietQR',
      'inv.pay_card': '💳 Credit Card',
      'inv.pdf_btn': '📄 Download PDF',
      'inv.vietqr_title': 'VietQR Bank Transfer',
      'inv.vietqr_sub': '24/7 instant automated payment reconciliation',
      'inv.bank_name': 'Bank:',
      'inv.bank_account': 'Account Number:',
      'inv.bank_holder': 'Account Holder:',
      'inv.bank_amount': 'Amount to Pay:',
      'inv.bank_memo': 'Transfer Memo (Required):',
      'inv.bank_confirmed_btn': 'Simulate bank confirmation (sandbox)',
      'inv.card_title': 'International Credit Card Payment',
      'inv.card_sub': 'Supports Visa, Mastercard, AMEX via Stripe Gateway',
      'inv.card_number': 'Card Number',
      'inv.card_holder': 'Cardholder Name',
      'inv.card_expiry': 'Expiry Date (MM/YY)',
      'inv.card_cvc': 'Security Code (CVC / CVV)',
      'inv.card_pay_now': 'Pay Now',
      'inv.card_processing': 'Verifying Stripe payment...',

      // Docs Explorer
      'docs.title': 'API Documentation & Swagger Explorer',
      'docs.subtitle': 'Interactive docs, Request/Response payloads, and API Gateway integration',
      'docs.open_swagger': 'Open Raw Swagger UI',
      'docs.all': 'All',
      'docs.collapse': '▲ Collapse',
      'docs.details': '▼ Details',
      'docs.req_headers': 'Request Headers',
      'docs.req_body': 'Request Body (JSON)',
      'docs.res_sample': 'Response Sample (HTTP 200 OK)',
      'docs.copy_json': 'Copy JSON',
      'docs.test_playground': 'Test on API Playground',
      'docs.auth_required': '🔒 Auth Required',
      'docs.public': '🌐 Public',
      'docs.required': 'Required',
      'docs.optional': 'Optional',

      // Profile
      'profile.title': 'Profile & Security',
      'profile.subtitle': 'Update your details and change your password',
      'profile.info_title': 'Account Information',
      'profile.pass_title': 'Change Password',
      'profile.current_pass': 'Current Password',
      'profile.new_pass': 'New Password',

      // Auth
      'auth.login_title': 'Account Login',
      'auth.login_sub': 'Enter your credentials to access the Developer Portal',
      'auth.btn_login': 'Sign In',
      'auth.or_continue_with': 'Or continue with',
      'auth.or_register_with': 'Or register quickly with',
      'auth.demo_hint': 'Demo Quick-Fill Accounts (Click to fill):',
      'auth.no_account': "Don't have an account?",
      'auth.reg_link': 'Register Free Developer Account',
      'auth.register_title': 'Register Developer Account',
      'auth.register_sub': 'Create an account to get a free sk_live_ API Key instantly',
      'auth.full_name': 'Full Name',
      'auth.password': 'Password',
      'auth.btn_register': 'Create Account & Get API Key',
      'auth.have_account': 'Already have an account?',
      'auth.login_link': 'Sign in here',

      // Admin Management
      'admin.users_title': 'User Management',
      'admin.users_sub': 'List of all Developer and Admin accounts across the system',
      'admin.audit_title': 'Security Audit Logs',
      'admin.audit_sub': 'Real-time traceability for all critical operations in SaaS platform',
      'admin.th_name': 'Full Name',
      'admin.th_email': 'Email',
      'admin.th_role': 'Role',
      'admin.th_apikey': 'API Key',
      'admin.th_status': 'Status',
      'admin.th_created': 'Created Date',
      'admin.th_time': 'Timestamp',
      'admin.th_account': 'User Email',
      'admin.th_action': 'Action',
      'admin.th_target': 'Resource',
      'admin.th_ip': 'Client IP',
      'admin.th_detail': 'Description',
      'admin.no_logs': 'No audit logs recorded yet.',

      // Nav extra
      'nav.status': 'System Status',

      // Multi API Keys
      'keys.title': 'Multi-API Key Management',
      'keys.subtitle':
        'Create and manage multiple API keys with granular scopes, IP whitelisting, and custom rate limits',
      'keys.create_btn': '+ Create New API Key',
      'keys.th_name': 'Key Name',
      'keys.th_key': 'API Key',
      'keys.th_scopes': 'Scopes',
      'keys.th_ip_whitelist': 'IP Whitelist',
      'keys.th_rate_limit': 'Rate Limit / Min',
      'keys.th_status': 'Status',
      'keys.th_actions': 'Actions',
      'keys.modal_create_title': 'Create New API Key',
      'keys.modal_create_sub': 'Configure security permissions and constraints for this key',
      'keys.field_name': 'Key Name (e.g. Production Backend, Mobile App)',
      'keys.field_scopes': 'Permissions (Scopes)',
      'keys.field_ip_whitelist': 'IP Whitelist (Optional, comma-separated)',
      'keys.field_rate_limit': 'Custom Rate Limit (Req / Min)',
      'keys.field_expires_at': 'Expiration Date (Optional)',
      'keys.btn_create': 'Create Key',
      'keys.empty': 'No custom API keys created yet.',
      'keys.all_ips': 'All IPs',
      'keys.active': 'Active',
      'keys.revoked': 'Revoked',
      'keys.confirm_revoke': 'Are you sure you want to revoke this key?',
      'keys.created_alert': 'Your new API Key is ready! Please copy and store it securely.',

      // Invoices CSV
      'inv.export_csv': '📥 Export Invoices (CSV)',

      // Webhook Inspector
      'wh.inspect_logs': 'Delivery Logs',
      'wh.logs_modal_title': 'Webhook Delivery Inspector',
      'wh.th_event': 'Event',
      'wh.th_http_status': 'HTTP Status',
      'wh.th_latency': 'Latency',
      'wh.th_status': 'Status',
      'wh.th_retry': 'Retries',
      'wh.th_time': 'Timestamp',
      'wh.th_payload': 'Payload',
      'wh.th_response': 'Response',
      'wh.no_logs': 'No delivery logs recorded for this endpoint.',

      // System Status Page
      'status_page.all_operational_desc':
        'Live checks against the database, Redis, MongoDB and the gateway',
      'status_page.avg_latency': 'Average check latency',
      'status_page.global_edge': 'Time the health checks took to answer',
      'status_page.active_services': 'Services operational',
      'status_page.fully_monitored': 'Out of all checked services',
      'status_page.service_status_breakdown': 'Status by service',
      'status_page.powered_by': 'Data from GET /api/v1/public/status',
      'status_page.auto_refreshed': 'Refreshes every 30 seconds',
      'profile.status': 'Status',
      'profile.active_status': 'Active',
      'profile.joined_date': 'Joined',
      'profile.registered_email': 'Registered email',
      'profile.full_name': 'Full name',
      'profile.confirm_pass': 'Confirm new password',
      'profile.change_pass_btn': 'Change password',
      'status_page.title': 'SaaS System Status',
      'status_page.subtitle': 'Live status of the API gateway and its dependencies',
      'status_page.all_operational': 'All Systems Operational',
      'status_page.degraded': 'Degraded System Performance',
      'status_page.system_metrics': 'Real-Time Metrics',
      'status_page.overall_uptime': 'Uptime',
      'status_page.gateway_latency': 'Avg Gateway Latency',
      'status_page.active_nodes': 'Active Gateway Nodes',
      'status_page.services_title': 'Component & Service Status',
      'status_page.uptime_history': '90-Day Uptime History',
      'status_page.latency': 'Latency',
      'status_page.operational': 'Operational',
      'status_page.degraded_status': 'Degraded',
      'status_page.down': 'Down',
      'status_page.90_days_ago': '90 days ago',
      'status_page.today': 'Today',
      'status_page.100_uptime': '100% Uptime',
      'status_page.auto_refresh': 'Auto-refreshes every 30s',
      'status_page.back_to_portal': 'Back to Developer Portal',

      // Nav Tier 2
      'nav.alerts': 'Usage Alerts',
      'nav.teams': 'Team Workspace',

      // Usage Alerts
      'alerts.title': 'Automated Usage Alerts & Budget Quotas',
      'alerts.subtitle':
        'Checked every 5 minutes: you are notified in the app when the organization has used the chosen share of its free monthly requests (metered or tiered plans). Each rule fires at most once a month.',
      'alerts.create_btn': '+ New Alert Rule',
      'alerts.field_threshold': 'Alert Trigger Threshold (% Quota)',
      'alerts.field_channel': 'Notification Channel',
      'alerts.empty': 'No alert rules configured yet.',

      // Teams Workspace
      'teams.title': 'Organization & Team Workspace',
      'teams.subtitle':
        'Invite team members and manage granular access roles (Admin, Developer, Viewer)',
      'teams.invite_btn': '+ Invite Team Member',
      'teams.field_email': 'Member Email Address',
      'teams.field_role': 'Role',
      'teams.btn_send_invite': 'Send Invitation',
      'teams.th_member': 'Member',
      'teams.th_role': 'Role',
      'teams.th_status': 'Status',
      'teams.th_joined': 'Joined Date',
      'teams.th_actions': 'Actions',

      // Tier 3 Nav
      'nav.mock_apis': 'Mock API Engine',
      'nav.ai_copilot': 'AI API Copilot',
      'nav.admin_firewall': 'IP Firewall (CIDR)',

      // Tier 3 Mock APIs
      'mock.title': 'Dynamic Custom Mock API Engine',
      'mock.subtitle':
        'Create custom mock API endpoints with dynamic tags without writing backend code',
      'mock.create_btn': '+ Create Mock API',
      'mock.field_name': 'Mock Endpoint Name',
      'mock.field_path': 'Endpoint Path (e.g. /orders/recent)',
      'mock.empty': 'No mock APIs created yet. Click create to get started!',

      // Tier 3 AI Copilot
      'copilot.title': 'AI-Powered API Copilot',
      'copilot.subtitle':
        'Intelligent AI Assistant for interactive API exploration, multi-language code generation, and error debugging',
      'copilot.starters_title': 'Quick Starters & Examples',
      'copilot.starters_sub': 'Click on a starter query or type any question to ask AI Copilot',

      // Tier 3 IP Firewall
      'firewall.title': 'Gateway Firewall & CIDR Subnet Rules',
      'firewall.subtitle':
        'Manage IP Blacklist / Whitelist using CIDR notation to secure API Gateway',
      'firewall.create_btn': '+ Add Firewall Rule',
      'firewall.empty': 'No firewall rules configured.',

      // Tier 4, 5, 6 Enterprise
      'nav.sdk': 'Client SDK Generator',
      'nav.tracing': 'Distributed Tracing',
      'nav.replay': 'Traffic Shadow Replay',
      'nav.compliance': 'GDPR & Privacy Export',
      'nav.policies': 'Endpoint Traffic Policies',
      'nav.sla': 'SLA Probes & Uptime',
      'nav.live_logs': 'Real-time Live Logs',

      'sdk.title': 'Automated Client SDK Generator',
      'sdk.subtitle':
        'Automatically generate standardized SDK source code for Python, TypeScript, Java, and cURL from OpenAPI specs',
      'sdk.download_zip': 'Download SDK ZIP',

      'tracing.title': 'Distributed Request Tracing',
      'tracing.subtitle': 'Time spent by each gateway request, split by processing stage',
      'tracing.recent_traces': 'Recent Request Traces',
      'tracing.select_trace_prompt':
        'Select a trace from the left panel to inspect latency breakdown waterfall',

      'replay.title': 'API Traffic Shadowing & Replay',
      'replay.subtitle':
        'Record and replay live production traffic to Staging/Canary clusters for stress and regression testing',
      'replay.new_job': '+ Create Replay Job',
      'replay.job_name': 'Job Name',
      'replay.target_url': 'Target Cluster URL',
      'replay.total_reqs': 'Total Requests',
      'replay.success_rate': 'Success / Failed',
      'replay.status': 'Status',
      'replay.create_title': 'Initiate Shadow Traffic Replay Job',
      'replay.start_replay': 'Start Replay',

      'compliance.title': 'GDPR Compliance & Privacy Management',
      'compliance.subtitle':
        'Export complete personal data packages under GDPR Article 20 and submit Article 17 Right to Erasure requests',
      'compliance.export_title': 'Export Personal Data Package (Data Portability)',
      'compliance.export_desc':
        'Download full JSON archive of your user profile, issued API keys, transaction history, and consent audit logs.',
      'compliance.download_json': 'Download GDPR Data (JSON)',
      'compliance.delete_title': 'Request Account Deletion (Right to Erasure)',
      'compliance.delete_desc':
        'Submit an official request to permanently anonymize and purge your personal data under GDPR Article 17.',
      'compliance.submit_deletion_req': 'Submit Deletion Request',

      'policy.title': 'Endpoint Traffic Shaping & Granular Rate Limits',
      'policy.subtitle':
        'Configure granular per-endpoint rate limits, JSON Schema validation, and automated PII data masking',
      'policy.add_policy': '+ Add Endpoint Policy',
      'policy.path': 'Endpoint Path',
      'policy.method': 'HTTP Method',
      'policy.rate_limit': 'Rate Limit',
      'policy.burst': 'Burst Capacity',
      'policy.pii_mask': 'PII Masking',
      'policy.status': 'Status',
      'policy.create_title': 'Configure New Endpoint Policy',
      'policy.enable_pii': 'Enable automated PII data masking (Emails, Credit Cards)',

      'sla.title': 'SLA Probes & Automated Uptime Monitor',
      'sla.subtitle':
        'Synthetic Health Probes automatically verify API availability and calculate 99.99% SLA commitment metrics',
      'sla.add_probe': '+ Add Synthetic Probe',
      'sla.probe_name': 'Service Probe Name',
      'sla.target_url': 'Health Check Target URL',
      'sla.create_title': 'Add New Synthetic Probe',

      'logs.title': 'Real-time Live Gateway Log Stream',
      'logs.subtitle':
        'Live streaming tail of all incoming requests and outgoing responses flowing through the API Gateway',
      'logs.streaming_active': 'Live Streaming Active',
      'logs.streaming_paused': 'Stream Paused',
      'logs.clear_terminal': 'Clear Terminal',
    },
  };

  public t = (key: string): string => {
    const lang = this.currentLang();
    return this.translations[lang]?.[key] || key;
  };

  public setLanguage(lang: Language): void {
    this.currentLang.set(lang);
    localStorage.setItem('saas_lang', lang);
  }

  public toggleLanguage(): void {
    const next = this.currentLang() === 'vi' ? 'en' : 'vi';
    this.setLanguage(next);
  }

  private getStoredLang(): Language {
    const saved = localStorage.getItem('saas_lang') as Language;
    return saved === 'en' ? 'en' : 'vi';
  }
}
