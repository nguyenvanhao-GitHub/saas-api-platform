import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getProducts } from '@/lib/api/public';
import { config } from '@/lib/config';
import { formatCount, formatUsd } from '@/lib/format';
import { estimateQuote } from './actions';
import { QuoteEstimator } from './quote-estimator';

export const metadata: Metadata = {
  title: 'Bảng giá',
  description:
    'Các gói API theo tháng và công cụ ước tính chi phí theo số request, gồm VAT và mã giảm giá.',
  alternates: { canonical: '/pricing' },
};

const PLAN_TYPE_LABEL: Record<string, string> = {
  FIXED: 'Cố định',
  METERED: 'Theo lượt',
  TIERED: 'Bậc thang',
};

export default function PricingPage() {
  return (
    <div className="container-page py-14">
      <header className="max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-white">Bảng giá</h1>
        <p className="mt-3 text-slate-400">
          Mỗi gói có một mức phí tháng và giới hạn request mỗi phút; phần vượt mức tính theo lượt
          gọi thực tế. Giá niêm yết chưa gồm VAT 10%, công cụ ước tính bên dưới đã tính cả VAT.
        </p>
      </header>

      <section aria-labelledby="plans" className="mt-10">
        <h2 id="plans" className="sr-only">
          Các gói
        </h2>
        <Suspense fallback={<PlansSkeleton />}>
          <Plans />
        </Suspense>
      </section>

      <section aria-labelledby="estimator" className="mt-16">
        <h2 id="estimator" className="text-2xl font-bold text-white">
          Ước tính chi phí
        </h2>
        <p className="mt-2 mb-6 max-w-2xl text-slate-400">
          Thử mã <code className="font-mono text-brand-200">WELCOME50</code> để thấy giảm giá được
          áp dụng.
        </p>
        <QuoteEstimator action={estimateQuote} />
      </section>
    </div>
  );
}

/** Server Component: rendered from the cached product list, no client JavaScript. */
async function Plans() {
  const result = await getProducts();
  if (!result.ok) {
    return (
      <p role="alert" className="card p-6 text-sm text-amber-200">
        {result.error}
      </p>
    );
  }
  if (result.data.length === 0) {
    return <p className="card p-6 text-sm text-slate-400">Chưa có gói nào được công bố.</p>;
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {result.data.map((product) => (
        <li key={product.id} className="card flex flex-col p-6">
          <p className="label">{PLAN_TYPE_LABEL[product.planType] ?? product.planType}</p>
          <h3 className="mt-2 text-lg font-semibold text-white">{product.name}</h3>
          {product.description ? (
            <p className="mt-2 text-sm leading-6 text-slate-400">{product.description}</p>
          ) : null}
          <p className="mt-5 text-3xl font-bold text-white">
            {formatUsd(product.basePrice)}
            <span className="text-sm font-normal text-slate-400"> / tháng</span>
          </p>
          <p className="mt-1 text-sm text-slate-400">
            Tối đa {formatCount(product.rateLimitPerMinute)} request mỗi phút
          </p>
          <a href={`${config.consoleUrl}/register`} className="btn-secondary mt-6">
            Bắt đầu với gói này
          </a>
        </li>
      ))}
    </ul>
  );
}

function PlansSkeleton() {
  return (
    <ul aria-busy className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((index) => (
        <li key={index} className="card h-64 animate-pulse" />
      ))}
    </ul>
  );
}
