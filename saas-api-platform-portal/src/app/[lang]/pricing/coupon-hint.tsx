/** Offers the coupon named in the settings. Without one there is nothing to offer. */
export function CouponHint({ code, text }: { code: string; text: string }) {
  if (!code) return null;
  const [before, after] = text.split('{code}');
  return (
    <p className="mt-2 max-w-2xl text-slate-400">
      {before}
      <code className="font-mono text-brand-200">{code}</code>
      {after}
    </p>
  );
}
