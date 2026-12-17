import Link from 'next/link';
import { config } from '@/lib/config';

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-800 py-10 text-sm text-slate-500">
      <div className="container-page flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p>SaaS API Platform · dự án cá nhân, mã nguồn mở</p>
        <nav aria-label="Chân trang" className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/docs" className="hover:text-slate-300">
            Tài liệu
          </Link>
          <Link href="/status" className="hover:text-slate-300">
            Trạng thái
          </Link>
          <a href={`${config.gatewayOrigin}/docs`} className="hover:text-slate-300">
            OpenAPI
          </a>
          <a
            href="https://github.com/nguyenvanhao-GitHub/saas-api-platform"
            className="hover:text-slate-300"
          >
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
