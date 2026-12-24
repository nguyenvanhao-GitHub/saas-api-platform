import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { type Dictionary, getDictionary } from '@/i18n/get-dictionary';
import { format } from '@/i18n/format-message';
import { hasLocale, type Locale } from '@/i18n/locales';
import { alternates } from '@/i18n/metadata';
import { getProducts } from '@/lib/api/public';
import { config, consoleLink } from '@/lib/config';
import { formatCount, formatUsd } from '@/lib/format';
import { estimateQuote } from './actions';
import { CouponHint } from './coupon-hint';
import { QuoteEstimator } from './quote-estimator';

export async function generateMetadata({
  params,
}: PageProps<'/[lang]/pricing'>): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = await getDictionary(lang);
  return {
    title: t.pricing.title,
    description: t.pricing.metaDescription,
    alternates: alternates(lang, '/pricing'),
  };
}

export default async function PricingPage({ params }: PageProps<'/[lang]/pricing'>) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);

  return (
    <div className="container-page py-14">
      <header className="max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-white">{t.pricing.title}</h1>
        <p className="mt-3 text-slate-400">{t.pricing.lead}</p>
      </header>

      <section aria-labelledby="plans" className="mt-10">
        <h2 id="plans" className="sr-only">
          {t.pricing.plansHeading}
        </h2>
        <Suspense fallback={<PlansSkeleton />}>
          <Plans lang={lang} t={t} />
        </Suspense>
        <p className="mt-4 max-w-3xl text-sm leading-6 text-slate-400">{t.pricing.rpmNote}</p>
      </section>

      <section aria-labelledby="estimator" className="mt-16">
        <h2 id="estimator" className="text-2xl font-bold text-white">
          {t.pricing.estimatorTitle}
        </h2>
        <CouponHint code={config.promoCode} text={t.pricing.couponHint} />
        <div className="mt-6">
          <QuoteEstimator
            action={estimateQuote}
            lang={lang}
            t={t.estimator}
            promoCode={config.promoCode}
          />
        </div>
      </section>

      <section aria-labelledby="billing" className="mt-16">
        <h2 id="billing" className="text-2xl font-bold text-white">
          {t.pricing.billingTitle}
        </h2>
        <ul className="mt-4 max-w-3xl list-disc space-y-2 pl-5 leading-7 text-slate-400">
          {t.pricing.billing.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Server Component: rendered from the cached product list, no client JavaScript. */
async function Plans({ lang, t }: { lang: Locale; t: Dictionary }) {
  const result = await getProducts(lang);
  if (!result.ok) {
    return (
      <p role="alert" className="card p-6 text-sm text-amber-200">
        {result.error === 'unreachable' ? t.errors.unreachable : t.errors.productsFailed}
      </p>
    );
  }
  if (result.data.length === 0) {
    return <p className="card p-6 text-sm text-slate-400">{t.pricing.noPlans}</p>;
  }
  const planTypes: Record<string, string> = t.pricing.planTypes;
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {result.data.map((product) => (
        <li key={product.id} className="card flex flex-col p-6">
          <p className="label">{planTypes[product.planType] ?? product.planType}</p>
          <h3 className="mt-2 text-lg font-semibold text-white">{product.name}</h3>
          {product.description ? (
            <p className="mt-2 text-sm leading-6 text-slate-400">{product.description}</p>
          ) : null}
          <p className="mt-5 text-3xl font-bold text-white">
            {formatUsd(product.basePrice, lang)}
            <span className="text-sm font-normal text-slate-400"> {t.pricing.perMonth}</span>
          </p>
          <p className="mt-1 text-sm text-slate-400">
            {format(t.pricing.maxRpm, { n: formatCount(product.rateLimitPerMinute, lang) })}
          </p>
          <a href={consoleLink('register', lang, product.code)} className="btn-secondary mt-6">
            {t.pricing.startWithPlan}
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
        <li key={index} className="card h-64 animate-pulse motion-reduce:animate-none" />
      ))}
    </ul>
  );
}
