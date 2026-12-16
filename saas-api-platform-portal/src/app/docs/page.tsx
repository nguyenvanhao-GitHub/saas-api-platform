import type { Metadata } from 'next';
import Link from 'next/link';
import { DOCS } from '@/content/docs';
import { config } from '@/lib/config';

export const metadata: Metadata = {
  title: 'Tài liệu cho developer',
  description:
    'Hướng dẫn tích hợp API gateway: xác thực, giới hạn tần suất, cache, che PII và mã lỗi.',
  alternates: { canonical: '/docs' },
};

export default function DocsIndexPage() {
  return (
    <article className="doc">
      <h1>Tài liệu cho developer</h1>
      <p>
        Các trang dưới đây mô tả cách gọi API của bạn qua gateway. Tài liệu API quản trị (tạo API,
        key, chính sách) ở dạng OpenAPI tại <a href={`${config.gatewayOrigin}/docs`}>/docs</a> của
        backend.
      </p>
      <ul className="mt-8 grid list-none gap-3 pl-0 sm:grid-cols-2">
        {DOCS.map((doc) => (
          <li key={doc.slug} className="card p-5">
            <Link
              href={`/docs/${doc.slug}`}
              className="font-semibold text-white no-underline hover:text-brand-300"
            >
              {doc.title}
            </Link>
            <p className="mt-1.5 text-sm leading-6 text-slate-400">{doc.description}</p>
          </li>
        ))}
      </ul>
    </article>
  );
}
