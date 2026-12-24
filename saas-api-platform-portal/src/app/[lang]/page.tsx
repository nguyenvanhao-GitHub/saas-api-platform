import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CodeBlock } from '@/components/code-block';
import { RequestFlow } from '@/components/request-flow';
import { getDictionary } from '@/i18n/get-dictionary';
import { hasLocale, localePath } from '@/i18n/locales';
import { alternates } from '@/i18n/metadata';
import { config, consoleLink } from '@/lib/config';

/** Title and description come from the layout. */
export async function generateMetadata({ params }: PageProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params;
  return hasLocale(lang) ? { alternates: alternates(lang, '/') } : {};
}

export default async function HomePage({ params }: PageProps<'/[lang]'>) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = (await getDictionary(lang)).home;

  const sample = `curl -i ${config.gatewayOrigin}/gw/acme/fx-rates/rates \\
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
            <p className="label text-brand-300">{t.eyebrow}</p>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-white sm:text-5xl">
              {t.title}
            </h1>
            <p className="mt-5 max-w-xl text-lg text-slate-400">{t.lead}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={consoleLink('register', lang)} className="btn-primary">
                {t.createOrg}
              </a>
              <Link href={localePath(lang, '/docs/getting-started')} className="btn-secondary">
                {t.readGuide}
              </Link>
            </div>
          </div>
          <CodeBlock code={sample} label={t.sampleLabel} />
        </div>
      </section>

      <section className="container-page py-16">
        <h2 className="text-2xl font-bold text-white">{t.flowTitle}</h2>
        <p className="mt-2 max-w-2xl text-slate-400">{t.flowLead}</p>
        <RequestFlow steps={t.pipeline} />
      </section>

      <section className="container-page pb-20">
        <h2 className="text-2xl font-bold text-white">{t.featuresTitle}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {t.features.map((feature) => (
            <article key={feature.title} className="card p-5">
              <h3 className="font-semibold text-white">{feature.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">{feature.body}</p>
            </article>
          ))}
        </div>
        <div className="card mt-10 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-white">{t.pricingTitle}</p>
            <p className="text-sm text-slate-400">{t.pricingBody}</p>
          </div>
          <Link href={localePath(lang, '/pricing')} className="btn-primary">
            {t.pricingCta}
          </Link>
        </div>
      </section>
    </>
  );
}
