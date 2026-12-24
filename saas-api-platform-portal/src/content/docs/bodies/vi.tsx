import Link from 'next/link';
import { CodeBlock } from '@/components/code-block';
import { config, consoleLink } from '@/lib/config';
import type { DocBodies } from '../index';
import {
  CALL_GATEWAY_SAMPLE,
  problemSample,
  VERIFY_WEBHOOK_SAMPLE,
  WEBHOOK_REQUEST_SAMPLE,
} from '../samples';

const gw = (path: string) => `${config.gatewayOrigin}/gw/acme${path}`;

function GettingStarted() {
  return (
    <>
      <p>
        Gateway đứng giữa khách hàng của bạn và backend của bạn. Bạn đăng ký backend một lần, phát
        API key cho khách, và mọi request đi qua địa chỉ dạng:
      </p>
      <CodeBlock code={`${config.gatewayOrigin}/gw/{tổ-chức}/{api}/{đường-dẫn}`} />
      <h2>1. Tạo tổ chức</h2>
      <p>
        <a href={consoleLink('register', 'vi')}>Đăng ký tài khoản</a> trên console. Mỗi tài khoản có
        sẵn một tổ chức; slug của tổ chức là đoạn đầu tiên sau <code>/gw/</code>. Bạn có thể mời
        đồng nghiệp với vai trò Owner, Admin, Developer, Support hoặc Viewer.
      </p>
      <h2>2. Đăng ký API upstream</h2>
      <p>
        Trong console, mở <strong>API upstream</strong> → <strong>Thêm API</strong> và nhập:
      </p>
      <ul>
        <li>
          <strong>Slug</strong>, ví dụ <code>fx-rates</code>: đoạn thứ hai của đường dẫn gateway.
        </li>
        <li>
          <strong>Base URL</strong> của backend, ví dụ <code>https://api.example.com/v1</code>. Địa
          chỉ phải dùng <code>https://</code>; địa chỉ nội bộ (127.0.0.1, 10.x, 169.254.x…) bị từ
          chối để tránh SSRF.
        </li>
        <li>
          <strong>Timeout</strong>, <strong>thời gian cache GET</strong> và{' '}
          <strong>giới hạn request mỗi phút</strong> cho API này.
        </li>
      </ul>
      <h2>3. Tạo API key</h2>
      <p>
        Mở <strong>API keys</strong> → <strong>Tạo key</strong>. Key có dạng <code>sk_live_</code> +
        32 ký tự và <strong>chỉ hiện một lần</strong>: hệ thống chỉ lưu bản băm SHA-256 nên không ai
        xem lại được. Hãy lưu key vào biến môi trường của backend gọi API, không đặt trong code phía
        trình duyệt.
      </p>
      <h2>4. Gọi request đầu tiên</h2>
      <CodeBlock
        label="Terminal"
        code={`curl -i ${gw('/fx-rates/rates')} \\
  -H "X-API-KEY: $SAAS_API_KEY"`}
      />
      <p>
        Phần sau <code>/fx-rates</code> được nối vào base URL, giữ nguyên query string. Phản hồi có
        thêm <code>X-RateLimit-Limit</code>, <code>X-RateLimit-Remaining</code>,{' '}
        <code>X-Cache</code> và <code>X-Request-Id</code>. Backend của bạn nhận được{' '}
        <code>X-Forwarded-For</code> (IP thật của khách), cùng một <code>X-Request-Id</code> và{' '}
        <code>X-Gateway-Organization</code>. Cookie không đi qua gateway: header{' '}
        <code>X-API-KEY</code> và <code>Cookie</code> không được gửi tới backend, còn{' '}
        <code>Set-Cookie</code> bị xóa khỏi phản hồi của backend.
      </p>
      <p>
        Tiếp theo: đọc về <Link href="/vi/docs/rate-limits">giới hạn tần suất</Link> và{' '}
        <Link href="/vi/docs/errors">mã lỗi</Link> để client xử lý đúng các trường hợp bị từ chối.
      </p>
    </>
  );
}

function Authentication() {
  return (
    <>
      <p>
        Mỗi request tới gateway phải có header <code>X-API-KEY</code>. Key thuộc về một tổ chức và
        chỉ dùng được với API của chính tổ chức đó.
      </p>
      <CodeBlock code={`X-API-KEY: sk_live_7Qh2...`} />
      <h2>Gateway kiểm tra những gì</h2>
      <ol>
        <li>Key có đúng định dạng và tồn tại (so khớp bản băm SHA-256).</li>
        <li>
          Key đang bật và thuộc tổ chức trong đường dẫn. Key của tổ chức khác bị coi như key không
          tồn tại.
        </li>
        <li>Key chưa hết hạn, nếu bạn đặt ngày hết hạn.</li>
        <li>
          API được gọi nằm trong <strong>phạm vi</strong> của key. Key không giới hạn phạm vi gọi
          được mọi API của tổ chức.
        </li>
        <li>
          IP của client nằm trong <strong>danh sách IP</strong> của key (dạng CIDR, ví dụ{' '}
          <code>203.0.113.0/24</code>), nếu có.
        </li>
      </ol>
      <h2>Lỗi xác thực</h2>
      <table>
        <thead>
          <tr>
            <th>HTTP</th>
            <th>Mã</th>
            <th>Nguyên nhân</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_MISSING</code>
            </td>
            <td>Không có header X-API-KEY</td>
          </tr>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_INVALID</code>
            </td>
            <td>Sai key, key đã thu hồi, tạm dừng hoặc của tổ chức khác</td>
          </tr>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_EXPIRED</code>
            </td>
            <td>Key đã quá ngày hết hạn</td>
          </tr>
          <tr>
            <td>403</td>
            <td>
              <code>API_KEY_SCOPE</code>
            </td>
            <td>Key không được phép gọi API này</td>
          </tr>
          <tr>
            <td>403</td>
            <td>
              <code>API_KEY_IP_NOT_ALLOWED</code>
            </td>
            <td>IP của client không nằm trong danh sách của key</td>
          </tr>
        </tbody>
      </table>
      <h2>Thực hành tốt</h2>
      <ul>
        <li>
          Mỗi môi trường (staging, production) một key riêng, để thu hồi một key không ảnh hưởng nơi
          khác.
        </li>
        <li>Giới hạn phạm vi và IP cho key của server; thu hồi ngay khi nghi lộ key.</li>
        <li>Không gọi gateway trực tiếp từ trình duyệt: key sẽ lộ trong mã nguồn trang.</li>
      </ul>
    </>
  );
}

function RateLimits() {
  return (
    <>
      <p>
        Mỗi request đi qua hai giới hạn. Cả hai dùng thuật toán token bucket, chạy nguyên tử trong
        Redis nên đúng cả khi nhiều request tới cùng lúc.
      </p>
      <ul>
        <li>
          <strong>Key và API.</strong> Mỗi cặp (API key, API) được gửi số request mỗi phút theo mức
          chặt hơn giữa giới hạn của key và giới hạn của API. Key mới bắt đầu ở 60 request mỗi phút,
          API mới ở 600; bạn đổi được cả hai trong console.
        </li>
        <li>
          <strong>Gói.</strong> Số request mỗi phút của gói tính chung cho mọi key và mọi API của tổ
          chức. Tổ chức chưa có gói thì không có giới hạn này.
        </li>
      </ul>
      <p>
        Vì vậy gói 600 request mỗi phút không nâng mức 60 của key mới: hãy đặt cho từng key mức mà
        client của nó cần.
      </p>
      <h2>Header giới hạn tần suất</h2>
      <p>
        Khi key được chấp nhận, mọi phản hồi đều có hai header <code>X-RateLimit</code>, kể cả phản
        hồi lỗi. Chúng cho biết giới hạn đang còn ít request nhất, có thể là giới hạn của gói. Phản
        hồi 401, 403, 404, <code>INTERNAL_ERROR</code> và <code>SERVICE_UNAVAILABLE</code> không có
        hai header này, nên đừng coi header bị thiếu là 0.
      </p>
      <table>
        <thead>
          <tr>
            <th>Header</th>
            <th>Ý nghĩa</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>X-RateLimit-Limit</code>
            </td>
            <td>Số request tối đa mỗi phút</td>
          </tr>
          <tr>
            <td>
              <code>X-RateLimit-Remaining</code>
            </td>
            <td>Số request còn lại ngay lúc này</td>
          </tr>
          <tr>
            <td>
              <code>Retry-After</code>
            </td>
            <td>
              Chỉ có với <code>RATE_LIMITED</code> và <code>UPSTREAM_CIRCUIT_OPEN</code>: số giây
              cần chờ
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        Token được nạp lại đều theo thời gian chứ không reset đầu mỗi phút, nên client nên chờ đúng{' '}
        <code>Retry-After</code> thay vì đợi sang phút mới.
      </p>
      <h2>Xử lý 429 và 503 phía client</h2>
      <p>
        Với <code>RATE_LIMITED</code> và <code>UPSTREAM_CIRCUIT_OPEN</code>, gateway từ chối trước
        khi gọi backend, nên gửi lại cả <code>POST</code> cũng an toàn.
      </p>
      <CodeBlock label="Node.js 20+" code={CALL_GATEWAY_SAMPLE} />
      <h2>Những gì được tính phí</h2>
      <p>
        Chỉ tính phí lượt gọi có phản hồi 2xx và được gửi trọn vẹn, kể cả phản hồi trả từ cache.
        Lượt gọi bị từ chối hoặc bị lỗi không mất phí. Gói theo lượt và bậc thang gồm 1.000 lượt gọi
        mỗi tháng, gói cố định gồm mọi lượt gọi. Tháng tính theo giờ UTC.
      </p>
    </>
  );
}

function CachingAndPii() {
  return (
    <>
      <h2>Cache phản hồi GET</h2>
      <p>
        Khi API có thời gian cache lớn hơn 0, gateway lưu phản hồi <code>200</code> của request{' '}
        <code>GET</code> trong Redis. Phản hồi đã lưu được dùng cho mọi key của tổ chức khi request
        có cùng đường dẫn, query string và header. Những header không làm thay đổi nội dung, như{' '}
        <code>User-Agent</code>, không được so sánh.
      </p>
      <table>
        <thead>
          <tr>
            <th>X-Cache</th>
            <th>Ý nghĩa</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>HIT</code>
            </td>
            <td>Trả từ cache, backend không nhận request</td>
          </tr>
          <tr>
            <td>
              <code>MISS</code>
            </td>
            <td>Gọi backend và lưu vào cache cho lần sau</td>
          </tr>
          <tr>
            <td>
              <code>BYPASS</code>
            </td>
            <td>Đã gọi backend và không lưu gì, vì một trong các lý do bên dưới</td>
          </tr>
        </tbody>
      </table>
      <p>Phản hồi không được cache khi:</p>
      <ul>
        <li>API tắt cache, hoặc method không phải GET;</li>
        <li>
          request có <code>Authorization</code>, <code>Cookie</code>, <code>Range</code>,{' '}
          <code>Cache-Control</code>, <code>Pragma</code> hoặc một điều kiện như{' '}
          <code>If-None-Match</code>;
        </li>
        <li>
          backend trả về <code>Set-Cookie</code>, <code>Cache-Control</code>, <code>Expires</code>,
          hoặc <code>Vary</code> có giá trị khác <code>Accept</code>, <code>Accept-Language</code>{' '}
          và <code>Accept-Encoding</code>;
        </li>
        <li>
          phản hồi không phải <code>200</code>, bị nén, lớn hơn 1 MB, hoặc không phải JSON, text hay
          XML.
        </li>
      </ul>
      <p>
        Request trả từ cache vẫn tính vào giới hạn tần suất và vẫn tính phí như mọi lượt gọi thành
        công khác. Khi bạn sửa cấu hình API, cấu hình mới có hiệu lực ngay; phản hồi đã cache hết
        hạn theo thời gian cache đã đặt.
      </p>
      <h2>Che dữ liệu cá nhân (PII)</h2>
      <p>
        Tạo <strong>chính sách endpoint</strong> cho một API và bật che PII. Gateway che dữ liệu
        trong phản hồi trước khi gửi cho client:
      </p>
      <table>
        <thead>
          <tr>
            <th>Loại</th>
            <th>Trước</th>
            <th>Sau</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Email</td>
            <td>
              <code>nguyenvanan@gmail.com</code>
            </td>
            <td>
              <code>ng***@gmail.com</code>
            </td>
          </tr>
          <tr>
            <td>Số điện thoại Việt Nam</td>
            <td>
              <code>0912345678</code>, cả dạng <code>+84</code>
            </td>
            <td>
              <code>0912****78</code>
            </td>
          </tr>
          <tr>
            <td>Số thẻ (13–19 chữ số)</td>
            <td>
              <code>4111 1111 1111 1111</code>
            </td>
            <td>
              <code>****-****-****-1111</code>
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        Trường có tên nhạy cảm, như <code>password</code>, <code>token</code> hay{' '}
        <code>address</code>, được thay bằng <code>***</code>. Nếu trường đó chứa object hoặc danh
        sách thì mọi giá trị bên trong đều bị che. Gateway chỉ che được JSON và văn bản thuần tới 1
        MB. Phản hồi dạng khác bị từ chối với mã <code>PII_INSPECTION_REQUIRED</code>, kể cả trang
        lỗi HTML do backend trả về.
      </p>
      <h2>Pattern của chính sách</h2>
      <ul>
        <li>
          <code>*</code> khớp đúng một đoạn đường dẫn: <code>/customers/*</code> khớp{' '}
          <code>/customers/42</code>.
        </li>
        <li>
          <code>**</code> khớp mọi phần còn lại: <code>/customers/**</code> khớp cả{' '}
          <code>/customers/42/orders</code>.
        </li>
        <li>
          Method <code>*</code> áp dụng cho mọi method. Khi nhiều chính sách cùng khớp, chính sách
          có đường dẫn hẹp nhất được chọn, sau đó tới chính sách có method cụ thể.
        </li>
        <li>
          Không phân biệt chữ hoa, chữ thường: <code>/Customers/42</code> cũng khớp{' '}
          <code>/customers/*</code>.
        </li>
      </ul>
    </>
  );
}

const ERRORS: Array<[number, string, string]> = [
  [400, 'INVALID_PATH', 'Đường dẫn chứa `..` hoặc ký tự không hợp lệ. Sửa URL phía client.'],
  [401, 'API_KEY_MISSING / INVALID / EXPIRED', 'Xem trang Xác thực. Không nên tự thử lại.'],
  [403, 'IP_BLOCKED', 'IP bị tường lửa của tổ chức hoặc nền tảng chặn.'],
  [403, 'API_KEY_SCOPE / API_KEY_IP_NOT_ALLOWED', 'Key không đủ quyền cho API hoặc IP này.'],
  [
    403,
    'ORGANIZATION_SUSPENDED',
    'Nền tảng đã tạm ngừng tổ chức này. Chủ sở hữu xem lý do trong phần thông báo của console.',
  ],
  [404, 'GATEWAY_ROUTE_NOT_FOUND', 'Sai slug tổ chức/API, hoặc API đang tạm dừng.'],
  [413, 'PAYLOAD_TOO_LARGE', 'Body request lớn hơn 10 MB.'],
  [429, 'RATE_LIMITED', 'Chờ theo header Retry-After rồi gửi lại.'],
  [
    500,
    'INTERNAL_ERROR',
    'Chính gateway gặp lỗi, và backend có thể đã xử lý lượt gọi. GET thì cứ gửi lại; POST chỉ gửi lại khi backend nhận ra được request trùng.',
  ],
  [502, 'UPSTREAM_UNAVAILABLE', 'Không kết nối được backend. Có thể thử lại sau.'],
  [
    502,
    'PII_INSPECTION_REQUIRED',
    'Phản hồi cần che PII không phải JSON hoặc văn bản thuần UTF-8 hợp lệ.',
  ],
  [502, 'UPSTREAM_BLOCKED', 'Backend trỏ tới địa chỉ nội bộ bị cấm.'],
  [502, 'UPSTREAM_RESPONSE_TOO_LARGE', 'Phản hồi cần che PII vượt 1 MB.'],
  [
    503,
    'SERVICE_UNAVAILABLE',
    'Gateway tạm thời không kiểm tra được giới hạn và chưa gọi backend. Thử lại sau vài giây.',
  ],
  [503, 'UPSTREAM_CIRCUIT_OPEN', 'Backend lỗi liên tục nên gateway tạm ngắt. Chờ Retry-After.'],
  [504, 'UPSTREAM_TIMEOUT', 'Backend không trả lời trong thời gian chờ của API.'],
];

function Errors() {
  return (
    <>
      <p>
        Lỗi do gateway tạo ra theo chuẩn{' '}
        <a href="https://www.rfc-editor.org/rfc/rfc9457">RFC 9457</a> (problem details, thay thế RFC
        7807), với <code>Content-Type: application/problem+json</code>. Nội dung theo ngôn ngữ trong
        header <code>Accept-Language</code> (<code>vi</code>, <code>en</code>, <code>ja</code>,{' '}
        <code>ko</code> hoặc <code>zh</code>); không có header này thì dùng tiếng Việt.
      </p>
      <p>
        Lỗi do backend của bạn trả về được chuyển nguyên trạng. Ngoại lệ là endpoint có bật che PII:
        phản hồi không che được sẽ thành <code>PII_INSPECTION_REQUIRED</code>.
      </p>
      <CodeBlock
        label="Accept-Language: vi"
        code={problemSample('Vượt quá giới hạn tần suất gọi API')}
      />
      <p>
        Hãy rẽ nhánh theo trường <code>code</code>, không theo nội dung <code>detail</code>. Khi báo
        lỗi, gửi kèm header <code>X-Request-Id</code> của phản hồi: dùng nó sẽ tìm được lượt gọi
        trong trang trace của console.
      </p>
      <h2>Danh sách mã lỗi</h2>
      <table>
        <thead>
          <tr>
            <th>HTTP</th>
            <th>Mã</th>
            <th>Ý nghĩa và cách xử lý</th>
          </tr>
        </thead>
        <tbody>
          {ERRORS.map(([status, code, meaning]) => (
            <tr key={code}>
              <td>{status}</td>
              <td>
                <code>{code}</code>
              </td>
              <td>{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Webhooks() {
  return (
    <>
      <p>
        Webhook báo cho máy chủ của bạn khi có việc xảy ra trong tổ chức, để bạn không phải hỏi đi
        hỏi lại. Trong console, mở <strong>Webhook</strong>, nhập một địa chỉ bắt đầu bằng{' '}
        <code>https://</code> và chọn các sự kiện. Secret ký dạng <code>whsec_…</code> chỉ hiện một
        lần: hãy lưu ở nơi máy chủ của bạn đọc được.
      </p>
      <h2>Các sự kiện</h2>
      <table>
        <thead>
          <tr>
            <th>Sự kiện</th>
            <th>Khi nào</th>
            <th>Các trường trong data</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>invoice.issued</code>
            </td>
            <td>Hóa đơn tháng đã được lập</td>
            <td>invoiceId, invoiceNumber, periodStart, periodEnd, amountUsd, amountVnd</td>
          </tr>
          <tr>
            <td>
              <code>invoice.paid</code>
            </td>
            <td>Hóa đơn đã được thanh toán</td>
            <td>invoiceId, invoiceNumber, amountUsd, paidVnd, transactionReference</td>
          </tr>
          <tr>
            <td>
              <code>invoice.cancelled</code>
            </td>
            <td>Hóa đơn chưa thanh toán đã bị hủy</td>
            <td>invoiceId, invoiceNumber, reason</td>
          </tr>
          <tr>
            <td>
              <code>subscription.created</code>
            </td>
            <td>Tổ chức đã mua một gói</td>
            <td>subscriptionId, productCode, planType</td>
          </tr>
          <tr>
            <td>
              <code>subscription.cancelled</code>
            </td>
            <td>Một gói đã kết thúc, kể cả khi được thay bằng gói khác</td>
            <td>subscriptionId, productCode</td>
          </tr>
          <tr>
            <td>
              <code>usage.alert</code>
            </td>
            <td>Mức sử dụng đạt ngưỡng bạn đặt, mỗi ngưỡng một lần mỗi tháng</td>
            <td>percent, used, quota, threshold</td>
          </tr>
          <tr>
            <td>
              <code>webhook.ping</code>
            </td>
            <td>
              Bạn bấm <strong>Gửi thử</strong>
            </td>
            <td>endpointId</td>
          </tr>
        </tbody>
      </table>
      <h2>Nội dung request</h2>
      <p>
        Mỗi sự kiện là một <code>POST</code> với body JSON. Ở đây body được trình bày cho dễ đọc,
        body thật nằm trên một dòng. <code>createdAt</code> là lúc sự kiện xảy ra.
      </p>
      <CodeBlock label="invoice.paid" code={WEBHOOK_REQUEST_SAMPLE} />
      <h2>Xác minh chữ ký</h2>
      <p>
        Ai cũng có thể gửi request tới địa chỉ của bạn, nên hãy kiểm tra{' '}
        <code>X-Webhook-Signature</code> trước khi tin vào body. <code>t</code> là thời điểm gửi
        tính bằng giây, <code>v1</code> là HMAC-SHA256 của <code>t</code>, một dấu chấm và body gốc,
        với khóa là toàn bộ secret.
      </p>
      <CodeBlock label="Node.js 20+" code={VERIFY_WEBHOOK_SAMPLE} />
      <p>
        Hãy dùng body đúng như lúc nhận. Body đã phân tích rồi ghi lại sẽ có byte khác và không qua
        được bước kiểm tra: đọc body bằng <code>express.raw()</code> trong Express hoặc{' '}
        <code>await request.text()</code> trong route của Next.js. Nếu kiểm tra không đạt, trả về
        400.
      </p>
      <h2>Trả lời nhanh</h2>
      <p>
        Mọi phản hồi 2xx trong vòng 5 giây được coi là đã nhận. Các trường hợp khác là thất bại, kể
        cả chuyển hướng. Hãy lưu sự kiện, trả lời, rồi mới làm phần việc lâu.
      </p>
      <h2>Gửi lại</h2>
      <p>
        Mỗi sự kiện được gửi tối đa 8 lần cho tới khi thành công: ngay lập tức, rồi sau 10 giây, 1
        phút, 5 phút, 30 phút, 2 giờ, 6 giờ và 12 giờ, tổng cộng khoảng 21 giờ. Sau lần cuối, sự
        kiện được đánh dấu là thất bại và chủ sở hữu của tổ chức nhận thông báo. Khi đó bạn có thể
        gửi lại từ console, từng sự kiện hoặc tất cả sự kiện thất bại. Sự kiện được giữ trong 30
        ngày.
      </p>
      <h2>Trùng lặp và thứ tự</h2>
      <ul>
        <li>
          Một sự kiện có thể tới hai lần, chẳng hạn khi phản hồi của bạn bị thất lạc.{' '}
          <code>id</code> giữ nguyên trong mọi lần gửi: hãy ghi nhớ nó và bỏ qua sự kiện đã xử lý.
        </li>
        <li>
          Sự kiện có thể tới không đúng thứ tự xảy ra. Hãy so sánh <code>createdAt</code>.
        </li>
      </ul>
      <h2>Tạm dừng, đổi secret, gửi thử</h2>
      <ul>
        <li>
          <strong>Tạm dừng:</strong> endpoint đang tạm dừng không nhận sự kiện mới. Những sự kiện
          đang chờ từ trước sẽ được gửi khi bạn bật lại.
        </li>
        <li>
          <strong>Đổi secret:</strong> secret mới ký mọi thứ được gửi từ lúc đó, kể cả sự kiện đang
          chờ. Trong lúc máy chủ của bạn chưa có secret mới, cứ từ chối request như bình thường:
          chúng sẽ được gửi lại sau.
        </li>
        <li>
          <strong>Gửi thử:</strong> gửi ngay một <code>webhook.ping</code> có chữ ký và chỉ gửi một
          lần. Dùng nó để kiểm tra địa chỉ và bước xác minh chữ ký.
        </li>
      </ul>
    </>
  );
}

export const vi: DocBodies = {
  'getting-started': GettingStarted,
  authentication: Authentication,
  'rate-limits': RateLimits,
  'caching-and-pii': CachingAndPii,
  errors: Errors,
  webhooks: Webhooks,
};
