/** The gateway pipeline, in the order ProxyService runs it, with the error each step can return. */
export const PIPELINE = [
  { step: 'Định tuyến', detail: '/gw/{tổ chức}/{api}/…', error: '404 GATEWAY_ROUTE_NOT_FOUND' },
  { step: 'Tường lửa IP', detail: 'Luật CIDR của tổ chức và nền tảng', error: '403 IP_BLOCKED' },
  { step: 'API key', detail: 'Băm SHA-256, phạm vi, IP, hạn dùng', error: '401 / 403 API_KEY_*' },
  { step: 'Rate limit', detail: 'Token bucket trong Redis', error: '429 RATE_LIMITED' },
  { step: 'Cache GET', detail: 'Trả ngay nếu còn hạn', error: 'X-Cache: HIT' },
  {
    step: 'Circuit breaker',
    detail: 'Ngắt khi upstream lỗi liên tục',
    error: '503 UPSTREAM_CIRCUIT_OPEN',
  },
  { step: 'Upstream', detail: 'Stream tới backend, có timeout', error: '504 UPSTREAM_TIMEOUT' },
  { step: 'Che PII', detail: 'Theo chính sách endpoint', error: 'email → ng***@…' },
] as const;

export function RequestFlow() {
  return (
    <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {PIPELINE.map((item, index) => (
        <li key={item.step} className="card relative p-4">
          <span className="font-mono text-xs text-brand-400">
            {String(index + 1).padStart(2, '0')}
          </span>
          <p className="mt-1 font-semibold text-white">{item.step}</p>
          <p className="mt-1 text-sm text-slate-400">{item.detail}</p>
          <p className="mt-3 font-mono text-[11px] text-slate-500">{item.error}</p>
        </li>
      ))}
    </ol>
  );
}
