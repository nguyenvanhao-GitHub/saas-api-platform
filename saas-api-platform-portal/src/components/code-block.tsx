/** Read-only code sample with a caption; no client JavaScript needed. */
export function CodeBlock({ code, label }: { code: string; label?: string }) {
  return (
    <figure className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950">
      {label ? (
        <figcaption className="border-b border-slate-800 bg-slate-900/70 px-4 py-2 text-xs text-slate-400">
          {label}
        </figcaption>
      ) : null}
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-6 text-slate-200">
        <code>{code}</code>
      </pre>
    </figure>
  );
}
