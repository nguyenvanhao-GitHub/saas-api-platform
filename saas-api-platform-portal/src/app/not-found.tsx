import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="container-page py-24 text-center">
      <p className="font-mono text-sm text-brand-400">404</p>
      <h1 className="mt-3 text-3xl font-bold text-white">Không tìm thấy trang</h1>
      <p className="mt-3 text-slate-400">Đường dẫn có thể đã đổi hoặc chưa từng tồn tại.</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link href="/" className="btn-primary">
          Về trang chủ
        </Link>
        <Link href="/docs" className="btn-secondary">
          Xem tài liệu
        </Link>
      </div>
    </div>
  );
}
