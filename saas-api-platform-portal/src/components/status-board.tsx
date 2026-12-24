import type vi from '@/i18n/dictionaries/vi.json';
import { type Locale, LOCALE_TAGS } from '@/i18n/locales';
import type { components } from '@/lib/api/schema';
import { formatDuration } from '@/lib/format';

type PublicStatus = components['schemas']['PublicStatusResponse'];
type ComponentStatus = components['schemas']['ServiceStatusResponse']['status'];
export type StatusTexts = (typeof vi)['status'] & { duration: (typeof vi)['duration'] };

const OVERALL_TONE: Record<PublicStatus['overallStatus'], string> = {
  ALL_SYSTEMS_OPERATIONAL: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  DEGRADED_PERFORMANCE: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  MAJOR_OUTAGE: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
};

const COMPONENT_DOT: Record<ComponentStatus, string> = {
  OPERATIONAL: 'bg-emerald-400',
  DEGRADED: 'bg-amber-400',
  DOWN: 'bg-rose-500',
};

/** "Updated {time}", in Vietnam time and the reader's notation. */
function CheckedAt({ iso, lang, t }: { iso: string; lang: Locale; t: StatusTexts }) {
  const time = new Intl.DateTimeFormat(LOCALE_TAGS[lang], {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(iso));
  const [before, after] = t.updatedAt.split('{time}');
  return (
    <p className="text-xs text-slate-400">
      {before}
      <time dateTime={iso}>{time}</time>
      {after}
    </p>
  );
}

/** Shown when the API itself does not answer: for a customer that is an outage. */
export function StatusOutage({
  message,
  checkedAt,
  lang,
  t,
}: {
  message: string;
  checkedAt: string;
  lang: Locale;
  t: StatusTexts;
}) {
  return (
    <div className="space-y-6">
      <div role="alert" className={`rounded-2xl border px-5 py-4 ${OVERALL_TONE.MAJOR_OUTAGE}`}>
        <p className="font-semibold">{t.overall.MAJOR_OUTAGE}</p>
        <p className="mt-1 text-sm">{message}</p>
      </div>
      <CheckedAt iso={checkedAt} lang={lang} t={t} />
    </div>
  );
}

/** Pure presentation of GET /public/status, so it can be unit tested without a server. */
export function StatusBoard({
  status,
  lang,
  t,
}: {
  status: PublicStatus;
  lang: Locale;
  t: StatusTexts;
}) {
  const operational = status.services.filter((s) => s.status === 'OPERATIONAL').length;
  const serviceNames: Record<string, string> = t.services;

  return (
    <div className="space-y-6">
      <div
        className={`rounded-2xl border px-5 py-4 font-semibold ${OVERALL_TONE[status.overallStatus]}`}
        role="status"
      >
        {t.overall[status.overallStatus]}
      </div>

      <dl className="grid gap-4 sm:grid-cols-3">
        <Metric term={t.uptime} value={formatDuration(status.uptimeSeconds, t.duration)} />
        <Metric term={t.avgLatency} value={`${status.avgLatencyMs} ms`} />
        <Metric term={t.operational} value={`${operational} / ${status.servicesCount}`} />
      </dl>

      <ul className="card divide-y divide-slate-800">
        {status.services.map((service) => (
          <li key={service.name} className="flex items-center justify-between gap-4 px-5 py-4">
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className={`h-2.5 w-2.5 rounded-full ${COMPONENT_DOT[service.status]}`}
              />
              <div>
                <p className="font-medium text-white">
                  {serviceNames[service.name] ?? service.name}
                </p>
                <p className="font-mono text-[11px] text-slate-400">{service.category}</p>
              </div>
            </div>
            <div className="flex items-center gap-5 text-sm">
              <span className="hidden font-mono text-slate-400 sm:inline">
                {service.latencyMs} ms
              </span>
              <span className="text-slate-200">{t.component[service.status]}</span>
            </div>
          </li>
        ))}
      </ul>

      <CheckedAt iso={status.lastUpdated} lang={lang} t={t} />
    </div>
  );
}

function Metric({ term, value }: { term: string; value: string }) {
  return (
    <div className="card p-5">
      <dt className="label">{term}</dt>
      <dd className="mt-2 text-2xl font-bold text-white">{value}</dd>
    </div>
  );
}
