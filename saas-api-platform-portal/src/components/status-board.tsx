import type { components } from '@/lib/api/schema';
import { formatDuration } from '@/lib/format';

type PublicStatus = components['schemas']['PublicStatusResponse'];
type ComponentStatus = components['schemas']['ServiceStatusResponse']['status'];

const OVERALL: Record<PublicStatus['overallStatus'], { label: string; tone: string }> = {
  ALL_SYSTEMS_OPERATIONAL: {
    label: 'Mọi dịch vụ hoạt động bình thường',
    tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  },
  DEGRADED_PERFORMANCE: {
    label: 'Một số dịch vụ đang suy giảm',
    tone: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  },
  MAJOR_OUTAGE: {
    label: 'Đang có sự cố lớn',
    tone: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  },
};

const COMPONENT: Record<ComponentStatus, { label: string; dot: string }> = {
  OPERATIONAL: { label: 'Hoạt động', dot: 'bg-emerald-400' },
  DEGRADED: { label: 'Suy giảm', dot: 'bg-amber-400' },
  DOWN: { label: 'Ngừng', dot: 'bg-rose-500' },
};

const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'medium',
  timeZone: 'Asia/Ho_Chi_Minh',
});

/** Pure presentation of GET /public/status, so it can be unit tested without a server. */
export function StatusBoard({ status }: { status: PublicStatus }) {
  const overall = OVERALL[status.overallStatus];
  const operational = status.services.filter((s) => s.status === 'OPERATIONAL').length;

  return (
    <div className="space-y-6">
      <div className={`rounded-2xl border px-5 py-4 font-semibold ${overall.tone}`} role="status">
        {overall.label}
      </div>

      <dl className="grid gap-4 sm:grid-cols-3">
        <Metric term="Thời gian chạy" value={formatDuration(status.uptimeSeconds)} />
        <Metric term="Độ trễ kiểm tra trung bình" value={`${status.avgLatencyMs} ms`} />
        <Metric term="Dịch vụ hoạt động" value={`${operational} / ${status.servicesCount}`} />
      </dl>

      <ul className="card divide-y divide-slate-800">
        {status.services.map((service) => {
          const state = COMPONENT[service.status];
          return (
            <li key={service.name} className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="flex items-center gap-3">
                <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${state.dot}`} />
                <div>
                  <p className="font-medium text-white">{service.name}</p>
                  <p className="font-mono text-[11px] text-slate-500">{service.category}</p>
                </div>
              </div>
              <div className="flex items-center gap-5 text-sm">
                <span className="hidden font-mono text-slate-400 sm:inline">
                  {service.latencyMs} ms
                </span>
                <span className="text-slate-200">{state.label}</span>
              </div>
            </li>
          );
        })}
      </ul>

      <p className="text-xs text-slate-500">
        Cập nhật lúc{' '}
        <time dateTime={status.lastUpdated}>{timeFormat.format(new Date(status.lastUpdated))}</time>{' '}
        (giờ Việt Nam)
      </p>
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
