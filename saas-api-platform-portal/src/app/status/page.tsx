import type { Metadata } from 'next';
import { Suspense } from 'react';
import { StatusBoard } from '@/components/status-board';
import { getPublicStatus, STATUS_REVALIDATE_SECONDS } from '@/lib/api/public';

export const metadata: Metadata = {
  title: 'Trạng thái hệ thống',
  description: 'Tình trạng hiện tại của API gateway và các thành phần phụ thuộc.',
  alternates: { canonical: '/status' },
};

export default function StatusPage() {
  return (
    <div className="container-page max-w-4xl py-14">
      <h1 className="text-3xl font-bold tracking-tight text-white">Trạng thái hệ thống</h1>
      <p className="mt-3 text-slate-400">
        Kiểm tra thật tới cơ sở dữ liệu, Redis, MongoDB và gateway. Trang được tạo lại tối đa mỗi{' '}
        {STATUS_REVALIDATE_SECONDS} giây.
      </p>
      <div className="mt-8">
        <Suspense fallback={<div aria-busy className="card h-80 animate-pulse" />}>
          <LiveStatus />
        </Suspense>
      </div>
    </div>
  );
}

async function LiveStatus() {
  const result = await getPublicStatus();
  if (!result.ok) {
    return (
      <p role="alert" className="card p-6 text-sm text-amber-200">
        {result.error}
      </p>
    );
  }
  return <StatusBoard status={result.data} />;
}
