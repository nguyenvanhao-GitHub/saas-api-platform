import Link from 'next/link';
import { CodeBlock } from '@/components/code-block';
import { config } from '@/lib/config';
import type { DocBodies } from '../index';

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
        <a href={`${config.consoleUrl}/register`}>Đăng ký tài khoản</a> trên console. Mỗi tài khoản
        có sẵn một tổ chức; slug của tổ chức là đoạn đầu tiên sau <code>/gw/</code>. Bạn có thể mời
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
          chỉ nội bộ (127.0.0.1, 10.x, 169.254.x…) bị từ chối để tránh SSRF.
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
        thêm <code>X-RateLimit-Limit</code>, <code>X-RateLimit-Remaining</code> và{' '}
        <code>X-Cache</code>. Backend của bạn nhận được <code>X-Forwarded-For</code> (IP thật của
        khách), <code>X-Request-Id</code> và <code>X-Gateway-Organization</code>; header{' '}
        <code>X-API-KEY</code> và cookie không bao giờ được chuyển tiếp.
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
        Giới hạn áp dụng cho từng cặp <strong>(API key, API)</strong> theo thuật toán token bucket,
        chạy nguyên tử trong Redis nên đúng cả khi nhiều request tới cùng lúc. Mức áp dụng là mức
        chặt hơn giữa giới hạn của key và giới hạn của API.
      </p>
      <h2>Header trong mỗi phản hồi</h2>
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
            <td>Chỉ có khi bị chặn: số giây cần chờ</td>
          </tr>
        </tbody>
      </table>
      <p>
        Token được nạp lại đều theo thời gian chứ không reset đầu mỗi phút, nên client nên chờ đúng{' '}
        <code>Retry-After</code> thay vì đợi sang phút mới.
      </p>
      <h2>Xử lý 429 phía client</h2>
      <CodeBlock
        label="Node.js 20+"
        code={`async function callGateway(url, init = {}, attempt = 0) {
  const res = await fetch(url, {
    ...init,
    headers: { ...init.headers, 'X-API-KEY': process.env.SAAS_API_KEY },
  });
  if (res.status === 429 && attempt < 3) {
    const waitSeconds = Number(res.headers.get('retry-after') ?? 1);
    await new Promise((r) => setTimeout(r, waitSeconds * 1000));
    return callGateway(url, init, attempt + 1);
  }
  return res;
}`}
      />
    </>
  );
}

function CachingAndPii() {
  return (
    <>
      <h2>Cache phản hồi GET</h2>
      <p>
        Khi API có thời gian cache lớn hơn 0, gateway lưu phản hồi <code>200</code> của request{' '}
        <code>GET</code> trong Redis, khoá theo đường dẫn và query string. Chỉ phản hồi dạng JSON,
        text hoặc XML, không nén và không quá 1 MB mới được cache.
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
            <td>
              Không áp dụng cache (method khác GET, API tắt cache, hoặc phản hồi dạng nhị phân)
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        Rate limit vẫn được tính cho request trả từ cache. Khi bạn sửa cấu hình API, cấu hình mới có
        hiệu lực ngay; phản hồi đã cache hết hạn theo thời gian cache đã đặt.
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
              <code>0912345678</code>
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
        sách thì mọi giá trị bên trong đều bị che. Gateway chỉ che được JSON và văn bản thuần; phản
        hồi dạng khác bị từ chối với mã <code>PII_INSPECTION_REQUIRED</code>.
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
  [404, 'GATEWAY_ROUTE_NOT_FOUND', 'Sai slug tổ chức/API, hoặc API đang tạm dừng.'],
  [413, 'PAYLOAD_TOO_LARGE', 'Body request lớn hơn 10 MB.'],
  [429, 'RATE_LIMITED', 'Chờ theo header Retry-After rồi gửi lại.'],
  [502, 'UPSTREAM_UNAVAILABLE', 'Không kết nối được backend. Có thể thử lại sau.'],
  [
    502,
    'PII_INSPECTION_REQUIRED',
    'Phản hồi cần che PII không phải JSON hoặc văn bản thuần UTF-8 hợp lệ.',
  ],
  [502, 'UPSTREAM_BLOCKED', 'Backend trỏ tới địa chỉ nội bộ bị cấm.'],
  [502, 'UPSTREAM_RESPONSE_TOO_LARGE', 'Phản hồi cần che PII hoặc cache vượt 1 MB.'],
  [503, 'UPSTREAM_CIRCUIT_OPEN', 'Backend lỗi liên tục nên gateway tạm ngắt. Chờ Retry-After.'],
  [504, 'UPSTREAM_TIMEOUT', 'Backend không trả lời trong thời gian chờ của API.'],
];

function Errors() {
  return (
    <>
      <p>
        Lỗi do gateway tạo ra theo chuẩn{' '}
        <a href="https://www.rfc-editor.org/rfc/rfc9457">RFC 9457</a> (problem details, thay thế RFC
        7807), với <code>Content-Type: application/problem+json</code>. Lỗi do backend của bạn trả
        về được chuyển nguyên trạng.
      </p>
      <CodeBlock
        label="HTTP 429"
        code={`{
  "type": "about:blank",
  "title": "Too Many Requests",
  "status": 429,
  "detail": "Vượt quá giới hạn tần suất gọi API",
  "code": "RATE_LIMITED",
  "instance": "/gw/acme/fx-rates/rates",
  "correlationId": "5f0c…",
  "timestamp": "2026-12-16T08:00:00.000Z"
}`}
      />
      <p>
        Hãy rẽ nhánh theo trường <code>code</code>, không theo nội dung <code>detail</code>. Khi báo
        lỗi cho đội vận hành, gửi kèm <code>correlationId</code>.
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

export const vi: DocBodies = {
  'getting-started': GettingStarted,
  authentication: Authentication,
  'rate-limits': RateLimits,
  'caching-and-pii': CachingAndPii,
  errors: Errors,
};
