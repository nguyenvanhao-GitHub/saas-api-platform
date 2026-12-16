import Link from 'next/link';
import { CodeBlock } from '@/components/code-block';
import { RequestFlow } from '@/components/request-flow';
import { config } from '@/lib/config';

const FEATURES = [
  {
    title: 'API key chỉ lưu bản băm',
    body: 'Key hiện đúng một lần khi tạo. Có thể giới hạn theo API, theo dải IP và đặt ngày hết hạn.',
  },
  {
    title: 'Giới hạn tần suất chính xác',
    body: 'Token bucket chạy nguyên tử trong Redis. Mỗi phản hồi có X-RateLimit-Remaining; vượt mức nhận 429 kèm Retry-After.',
  },
  {
    title: 'Che dữ liệu cá nhân',
    body: 'Bật theo từng endpoint: email, số điện thoại, số thẻ trong phản hồi được che trước khi tới client.',
  },
  {
    title: 'Chịu lỗi upstream',
    body: 'Timeout theo từng API trả 504, circuit breaker ngắt sau 5 lỗi liên tiếp và tự thử lại sau 30 giây.',
  },
  {
    title: 'Theo dõi từng request',
    body: 'Trace có waterfall thời gian, p95 theo API, live log qua Socket.IO và cảnh báo khi dùng gần hết hạn mức.',
  },
  {
    title: 'Tính cước theo lượt gọi',
    body: 'Gói cố định, theo lượt hoặc bậc thang, mã giảm giá, VAT, thanh toán VietQR và hóa đơn PDF.',
  },
];

export default function HomePage() {
  const sample = `curl ${config.gatewayOrigin}/gw/acme/fx-rates/rates \\
  -H "X-API-KEY: sk_live_..."

HTTP/1.1 200 OK
X-RateLimit-Limit: 60
X-RateLimit-Remaining: 59
X-Cache: MISS`;

  return (
    <>
      <section className="border-b border-slate-800/80 bg-[radial-gradient(ellipse_at_top,rgba(14,165,233,0.14),transparent_60%)]">
        <div className="container-page grid gap-12 py-20 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <p className="label text-brand-300">API gateway đa tổ chức</p>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-white sm:text-5xl">
              Đưa API của bạn ra thị trường, không phải tự viết lớp bảo vệ
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-400">
              Đăng ký backend của bạn, phát API key cho khách hàng. Gateway lo xác thực, giới hạn
              tần suất, che dữ liệu cá nhân, cache và tính cước.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={`${config.consoleUrl}/register`} className="btn-primary">
                Tạo tổ chức miễn phí
              </a>
              <Link href="/docs/getting-started" className="btn-secondary">
                Đọc hướng dẫn 5 phút
              </Link>
            </div>
          </div>
          <CodeBlock code={sample} label="Gọi API qua gateway" />
        </div>
      </section>

      <section className="container-page py-16">
        <h2 className="text-2xl font-bold text-white">Một request đi qua gateway thế nào</h2>
        <p className="mt-2 max-w-2xl text-slate-400">
          Mọi bước chạy trước khi request tới backend của bạn. Bước nào từ chối thì trả lỗi theo
          chuẩn RFC 7807 với mã lỗi cụ thể.
        </p>
        <RequestFlow />
      </section>

      <section className="container-page pb-20">
        <h2 className="text-2xl font-bold text-white">Có sẵn những gì</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => (
            <article key={feature.title} className="card p-5">
              <h3 className="font-semibold text-white">{feature.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">{feature.body}</p>
            </article>
          ))}
        </div>
        <div className="card mt-10 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-white">Muốn biết chi phí cho lưu lượng của bạn?</p>
            <p className="text-sm text-slate-400">
              Bảng giá có công cụ ước tính dùng chính billing engine của hệ thống.
            </p>
          </div>
          <Link href="/pricing" className="btn-primary">
            Xem bảng giá
          </Link>
        </div>
      </section>
    </>
  );
}
