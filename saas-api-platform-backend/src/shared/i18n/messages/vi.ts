/**
 * Vietnamese is the source catalog: every other language must define exactly
 * these keys (the compiler checks it). `{name}` marks a parameter.
 */
export const vi = {
  // Errors shared by every endpoint
  'error.validation': 'Dữ liệu gửi lên không hợp lệ',
  'error.duplicate': 'Dữ liệu đã tồn tại',
  'error.not_found': 'Không tìm thấy dữ liệu',
  'error.internal': 'Đã có lỗi xảy ra, vui lòng thử lại',
  'error.value_too_long': 'Giá trị quá dài',
  'error.value_out_of_range': 'Có giá trị số vượt quá giới hạn',
  'error.conflict': 'Dữ liệu vừa được thay đổi ở nơi khác, vui lòng thử lại',
  'error.bad_request': 'Yêu cầu không hợp lệ',
  'error.no_route': 'Không có địa chỉ này',
  'error.too_many_requests': 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút',
  'error.unavailable': 'Dịch vụ tạm thời không khả dụng, vui lòng thử lại sau',
  'error.body_too_large': 'Nội dung gửi lên quá lớn (tối đa 1 MB)',
  'error.unreadable_body': 'Không đọc được nội dung gửi lên',

  // Sign-in, sessions and permissions
  'auth.registered': 'Đăng ký tài khoản thành công',
  'auth.logged_in': 'Đăng nhập thành công',
  'auth.switched_org': 'Đã chuyển tổ chức',
  'auth.logged_out': 'Đăng xuất thành công',
  'auth.email_taken': 'Email đã được đăng ký trước đó',
  'auth.verify_first': 'Xác minh email trong hồ sơ trước khi thực hiện thao tác này.',
  'auth.mfa_required': 'Nhập mã 6 chữ số từ ứng dụng xác thực.',
  'auth.mfa_invalid': 'Mã không đúng, đã hết hạn hoặc đã được dùng.',
  'auth.mfa_unavailable': 'Tài khoản quản trị chưa được cấp khóa xác thực.',
  'auth.invalid_credentials': 'Email hoặc mật khẩu không chính xác',
  'auth.account_locked': 'Tài khoản đang bị khóa',
  'auth.not_member': 'Bạn không thuộc tổ chức này',
  'auth.session_expired': 'Phiên đăng nhập đã hết hạn',
  'auth.session_reused': 'Phát hiện phiên đăng nhập bị dùng lại, vui lòng đăng nhập lại',
  'auth.invalid_account': 'Tài khoản không hợp lệ',
  'auth.token_invalid': 'Token không hợp lệ',
  'auth.token_revoked': 'Token đã bị thu hồi',
  'auth.forbidden_feature': 'Bạn không có quyền truy cập chức năng này',
  'auth.forbidden_action': 'Bạn không có quyền thực hiện thao tác này',
  'auth.password_rule': 'Mật khẩu cần 8–72 ký tự, gồm ít nhất một chữ cái và một chữ số',

  // Users and organizations
  'user.profile_updated': 'Cập nhật hồ sơ thành công',
  'user.password_changed': 'Đổi mật khẩu thành công',
  'user.wrong_password': 'Mật khẩu hiện tại không đúng',
  'user.not_found': 'Không tìm thấy người dùng',
  'user.locked': 'Đã khóa tài khoản {email}',
  'user.unlocked': 'Đã mở khóa tài khoản {email}',
  'user.cannot_lock_admin': 'Không thể khóa tài khoản quản trị viên',
  'org.created': 'Đã tạo tổ chức',
  'org.invited': 'Đã gửi lời mời thành viên',
  'org.role_updated': 'Cập nhật quyền thành công',
  'org.member_removed': 'Đã xóa thành viên khỏi tổ chức',
  'org.cannot_invite_owner': 'Không thể mời thêm chủ sở hữu',
  'org.cannot_change_owner': 'Không thể thay đổi quyền chủ sở hữu',
  'org.cannot_remove_owner': 'Không thể xóa chủ sở hữu khỏi tổ chức',
  'org.member_not_found': 'Không tìm thấy thành viên',

  // Gateway control plane
  'gateway.api_created': 'Đã thêm API upstream',
  'gateway.api_updated': 'Đã cập nhật API upstream',
  'gateway.api_deleted': 'Đã xóa API upstream',
  'gateway.api_not_found': 'Không tìm thấy API upstream',
  'gateway.key_created': 'Đã tạo API key, hãy lưu lại ngay',
  'gateway.key_updated': 'Đã cập nhật API key',
  'gateway.key_revoked': 'Đã thu hồi API key',
  'gateway.key_not_found': 'API key không tồn tại',
  'gateway.key_expiry_past': 'Ngày hết hạn phải ở tương lai',
  'gateway.firewall_created': 'Đã thêm quy tắc tường lửa',
  'gateway.firewall_platform_created': 'Đã thêm quy tắc toàn hệ thống',
  'gateway.firewall_deleted': 'Đã xóa quy tắc tường lửa',
  'gateway.firewall_not_found': 'Không tìm thấy quy tắc tường lửa',
  'gateway.policy_not_found': 'Không tìm thấy endpoint policy',
  'gateway.slug_format': 'slug chỉ gồm chữ thường, số và dấu gạch ngang',
  'gateway.cidr_format': 'Nhập địa chỉ hoặc dải CIDR hợp lệ (IPv4 hay IPv6), ví dụ 203.0.113.0/24',

  // Gateway data plane (proxied calls)
  'proxy.api_not_found': 'Không tìm thấy API trên gateway',
  'proxy.ip_blocked': 'Địa chỉ IP bị chặn bởi tường lửa',
  'proxy.key_missing': 'Thiếu header X-API-KEY',
  'proxy.key_invalid': 'API key không hợp lệ',
  'proxy.key_expired': 'API key đã hết hạn',
  'proxy.key_api_forbidden': 'API key không được phép gọi API này',
  'proxy.key_ip_forbidden': 'IP không nằm trong danh sách cho phép của key',
  'proxy.rate_limited': 'Vượt quá giới hạn tần suất gọi API',
  'proxy.body_too_large': 'Request body vượt quá 10 MB',
  'proxy.path_encoding': 'Đường dẫn mã hóa URL không đúng',
  'proxy.path_characters': 'Đường dẫn chứa ký tự không được phép',
  'proxy.path_traversal': 'Đường dẫn không được chứa "." hoặc ".."',
  'proxy.circuit_open': 'Upstream đang gặp sự cố, vui lòng thử lại sau',
  'proxy.timeout': 'Upstream không phản hồi kịp thời gian chờ',
  'proxy.unsafe_upstream': 'Upstream trỏ tới địa chỉ không được phép',
  'proxy.unreachable': 'Không kết nối được tới upstream',
  'proxy.mask_required': 'Không thể che dữ liệu trong phản hồi này',
  'proxy.response_too_large': 'Phản hồi upstream quá lớn để xử lý',

  // Outbound URL checks (webhooks, upstreams)
  'net.invalid_url': 'URL không hợp lệ',
  'net.scheme_not_allowed': 'Chỉ chấp nhận {schemes}',
  'net.credentials_in_url': 'URL không được chứa thông tin đăng nhập',
  'net.dns_failed': 'Không phân giải được tên miền {host}',
  'net.private_address': 'Không được trỏ tới địa chỉ nội bộ hoặc mạng riêng',

  // Billing
  'billing.calculated': 'Tính toán cước phí thành công',
  'billing.product_created': 'Tạo gói API thành công',
  'billing.product_updated': 'Cập nhật gói API thành công',
  'billing.product_not_found': 'Không tìm thấy gói API',
  'billing.subscribed': 'Đăng ký gói API thành công',
  'billing.subscription_cancelled': 'Đã hủy gói đăng ký',
  'billing.subscription_not_found': 'Không tìm thấy gói đăng ký',
  'billing.coupon_created': 'Tạo mã giảm giá thành công',
  'billing.coupon_invalid': 'Mã giảm giá không hợp lệ',
  'billing.coupon_expired': 'Mã giảm giá đã hết hạn',
  'billing.coupon_used_up': 'Mã giảm giá đã hết lượt sử dụng',
  'billing.coupon_percent_max': 'Mã giảm theo phần trăm không được quá 100%',
  'billing.coupon_expiry_past': 'Ngày hết hạn của mã phải ở tương lai',
  'billing.coupon_new_plan_only':
    'Mã giảm giá chỉ dùng được khi đăng ký gói mới. Gói này đang giữ nguyên giá đã đăng ký.',
  'billing.invoice_issued': 'Đã phát hành hóa đơn',
  'billing.nothing_to_invoice': 'Tháng trước không có phí phát sinh để lập hóa đơn',
  'billing.invoice_not_found': 'Không tìm thấy hóa đơn',
  'billing.invoice_already_paid': 'Hóa đơn đã được thanh toán',
  'billing.invoice_cancelled': 'Đã hủy hóa đơn',
  'billing.invoice_not_pending': 'Chỉ hủy được hóa đơn chưa thanh toán',
  'billing.invoice_not_payable': 'Hóa đơn này đã hủy nên không nhận thanh toán',
  'billing.invoicing_off': 'Chức năng xuất hóa đơn đang tắt',
  'billing.payment_not_found': 'Không tìm thấy giao dịch',
  'billing.payment_resolved': 'Giao dịch này đã được xử lý',
  'billing.payment_needs_invoice': 'Hãy nhập số hóa đơn mà khoản chuyển này trả cho',
  'billing.payment_saved': 'Đã lưu cách xử lý giao dịch',
  'billing.pending_usage': 'Còn lượt gọi chưa đối soát',
  'billing.sandbox_off': 'Chức năng thanh toán đang tắt',
  'billing.sandbox_paid': 'Đã ghi nhận thanh toán (sandbox)',
  'billing.signature_invalid': 'Chữ ký webhook không hợp lệ',

  // Support tickets
  'ticket.created': 'Tạo yêu cầu hỗ trợ thành công',
  'ticket.transitioned': 'Cập nhật trạng thái ticket thành công',
  'ticket.not_found': 'Không tìm thấy ticket hỗ trợ',
  'ticket.invalid_transition': 'Không thể chuyển ticket từ {from} sang {to}',

  // Observability
  'obs.trace_not_found': 'Không tìm thấy trace {traceId}',
  'obs.stage_auth': 'Định tuyến, tường lửa IP, API key',
  'obs.stage_limits': 'Rate limit, cache, circuit breaker',
  'obs.stage_upstream': 'Upstream',
  'obs.alert_created': 'Tạo cảnh báo hạn mức thành công',
  'obs.alert_deleted': 'Đã xóa cảnh báo',
  'obs.alert_test_sent': 'Đã gửi cảnh báo thử nghiệm',
  'obs.alert_not_found': 'Không tìm thấy cảnh báo',
  'obs.notification_not_found': 'Không tìm thấy thông báo',
  'obs.all_read': 'Đã đánh dấu đọc toàn bộ thông báo',

  // Webhooks
  'webhook.created': 'Đăng ký webhook thành công',
  'webhook.secret_rotated': 'Đã đổi secret ký webhook',
  'webhook.test_sent': 'Đã gửi sự kiện kiểm thử',
  'webhook.test_failed': 'Địa chỉ nhận không trả lời thành công',
  'webhook.updated': 'Đã cập nhật webhook',
  'webhook.paused': 'Hãy bật lại webhook trước khi gửi lại',
  'webhook.replayed': 'Đang gửi lại các sự kiện',
  'webhook.nothing_to_replay': 'Không có sự kiện nào cần gửi lại',
  'webhook.not_found': 'Webhook không tồn tại',
  'webhook.events_format': 'events là * hoặc danh sách phân cách bằng dấu phẩy gồm: {events}',

  // In-app notifications (stored as key + parameters, shown in the reader's language)
  'notification.subscribed.title': 'Đăng ký gói API thành công',
  'notification.subscribed.content': 'Tổ chức của bạn đã dùng gói {product}.',
  'notification.plan_switched.title': 'Đã đổi gói cước',
  'notification.plan_switched.content':
    'Đã đổi từ gói {previous} sang gói {product}. Hóa đơn tháng này tính mỗi gói theo thời gian sử dụng.',
  'notification.invoice_issued.title': 'Hóa đơn mới đã được phát hành',
  'notification.invoice_issued.content':
    'Hóa đơn {invoiceNumber} trị giá ${amount} (gồm VAT) sẵn sàng thanh toán.',
  'notification.invoice_cancelled.title': 'Hóa đơn đã bị hủy',
  'notification.invoice_cancelled.content':
    'Hóa đơn {invoiceNumber} đã bị hủy, bạn không cần thanh toán. Lý do: {reason}',
  'notification.payment_received.title': 'Thanh toán thành công',
  'notification.payment_received.content': 'Hóa đơn {invoiceNumber} đã được thanh toán qua VietQR.',
  'notification.duplicate_payment.title': 'Nhận thêm một khoản chuyển',
  'notification.duplicate_payment.content':
    'Hóa đơn {invoiceNumber} đã được thanh toán trước đó. Khoản {amount} VND (mã {reference}) sẽ được hoàn lại.',
  'notification.payment_mismatch.title': 'Khoản chuyển đang được kiểm tra',
  'notification.payment_mismatch.content':
    'Chúng tôi nhận được {amount} VND cho hóa đơn {invoiceNumber}, trong khi số tiền cần trả là {expected} VND. Chúng tôi sẽ kiểm tra và liên hệ với bạn.',
  'notification.payment_review.title': 'Có khoản chuyển cần xử lý',
  'notification.payment_review.content':
    'Khoản chuyển {amount} VND (mã {reference}) không khớp với hóa đơn chưa thanh toán nào.',
  'notification.usage_alert.title': 'Đã dùng {percent}% hạn mức tháng',
  'notification.usage_alert.content':
    'Tổ chức đã dùng {used}/{quota} request miễn phí của tháng (ngưỡng cảnh báo {threshold}%). Phần vượt sẽ được tính phí.',
  'notification.alert_test.title': 'Cảnh báo thử nghiệm ({threshold}%)',
  'notification.alert_test.content':
    'Thông báo thử cho quy tắc cảnh báo {threshold}%. Cảnh báo được gửi trong ứng dụng.',
  'notification.ticket_reply.title': 'Yêu cầu {code} có phản hồi mới',
  'notification.ticket_reply.content': 'Bộ phận hỗ trợ đã trả lời yêu cầu "{title}".',
  'notification.webhook_failed.title': 'Webhook không gửi được',
  'notification.webhook_failed.content':
    'Đã thử nhiều lần nhưng không gửi được sự kiện {event} tới {url}. Hãy kiểm tra địa chỉ nhận rồi gửi lại trong trang Webhook.',

  // Around the notification in its email copy
  'mail.open_console': 'Mở bảng điều khiển',
  'mail.notification_reason': 'Bạn nhận thư này vì tài khoản của bạn có thông báo mới.',
} as const;

export type MessageKey = keyof typeof vi;
export type Messages = Record<MessageKey, string>;
