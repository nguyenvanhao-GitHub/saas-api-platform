/** Error each step of the gateway pipeline can return, in the order ProxyService runs them. */
export const PIPELINE_ERRORS = [
  '404 GATEWAY_ROUTE_NOT_FOUND',
  '403 IP_BLOCKED',
  '401 / 403 API_KEY_*',
  '429 RATE_LIMITED',
  'X-Cache: HIT',
  '503 UPSTREAM_CIRCUIT_OPEN',
  '504 UPSTREAM_TIMEOUT',
  'email → ng***@…',
] as const;

/** The gateway pipeline; step names and details come from the page's dictionary. */
export function RequestFlow({ steps }: { steps: ReadonlyArray<{ step: string; detail: string }> }) {
  return (
    <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((item, index) => (
        <li key={item.step} className="card relative p-4">
          <span className="font-mono text-xs text-brand-400">
            {String(index + 1).padStart(2, '0')}
          </span>
          <p className="mt-1 font-semibold text-white">{item.step}</p>
          <p className="mt-1 text-sm text-slate-400">{item.detail}</p>
          <p className="mt-3 font-mono text-[11px] text-slate-400">{PIPELINE_ERRORS[index]}</p>
        </li>
      ))}
    </ol>
  );
}
