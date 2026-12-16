'use client';

import { useActionState, type InputHTMLAttributes } from 'react';
import { formatCount, formatUnitUsd, formatUsd, formatVnd } from '@/lib/format';
import type { QuoteFormState } from './quote-form';
import { initialQuoteState, PLAN_TYPES } from './quote-form';

type Action = (state: QuoteFormState, formData: FormData) => Promise<QuoteFormState>;

const PLAN_LABELS: Record<(typeof PLAN_TYPES)[number], { name: string; hint: string }> = {
  FIXED: { name: 'Cố định', hint: 'Trả một mức mỗi tháng' },
  METERED: { name: 'Theo lượt', hint: '1.000 request miễn phí, sau đó $0.005' },
  TIERED: { name: 'Bậc thang', hint: 'Càng dùng nhiều, đơn giá càng giảm' },
};

/**
 * Price estimator. The action is passed in as a prop so tests can supply a
 * fake one; the page passes the real Server Action.
 */
export function QuoteEstimator({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, initialQuoteState);
  const fieldError = (name: string) =>
    state.status === 'invalid' ? state.fieldErrors[name] : undefined;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <form action={formAction} className="card space-y-5 p-6" noValidate>
        <fieldset>
          <legend className="label">Loại gói</legend>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {PLAN_TYPES.map((plan) => (
              <label
                key={plan}
                className="cursor-pointer rounded-xl border border-slate-700 px-3 py-2.5 text-center has-[:checked]:border-brand-500 has-[:checked]:bg-brand-500/10"
              >
                <input
                  type="radio"
                  name="planType"
                  value={plan}
                  defaultChecked={state.values.planType === plan}
                  className="sr-only"
                />
                <span className="block text-sm font-semibold text-white">
                  {PLAN_LABELS[plan].name}
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-slate-400">
                  {PLAN_LABELS[plan].hint}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <Field
          label="Giá gói mỗi tháng (USD)"
          name="basePriceUsd"
          inputMode="decimal"
          defaultValue={state.values.basePriceUsd}
          error={fieldError('basePriceUsd')}
        />
        <Field
          label="Số request dự kiến mỗi tháng"
          name="requestsUsed"
          inputMode="numeric"
          defaultValue={state.values.requestsUsed}
          error={fieldError('requestsUsed')}
        />
        <Field
          label="Mã giảm giá (không bắt buộc)"
          name="couponCode"
          placeholder="WELCOME50"
          defaultValue={state.values.couponCode}
          error={fieldError('couponCode')}
        />

        <button type="submit" disabled={pending} className="btn-primary w-full">
          {pending ? 'Đang tính…' : 'Tính chi phí'}
        </button>
      </form>

      <section aria-live="polite" aria-label="Kết quả báo giá" className="card p-6">
        {state.status === 'success' ? (
          <QuoteResult state={state} />
        ) : state.status === 'error' ? (
          <p role="alert" className="text-sm text-rose-300">
            {state.message}
          </p>
        ) : (
          <p className="text-sm text-slate-400">
            Chọn loại gói và số request, rồi bấm &quot;Tính chi phí&quot;. Báo giá được tính bởi
            chính billing engine của API, gồm VAT 10% và mã giảm giá.
          </p>
        )}
      </section>
    </div>
  );
}

function Field({
  label,
  name,
  error,
  ...input
}: {
  label: string;
  name: string;
  error?: string;
} & InputHTMLAttributes<HTMLInputElement>) {
  const errorId = `${name}-error`;
  return (
    <div>
      <label htmlFor={name} className="label">
        {label}
      </label>
      <input
        id={name}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className="input mt-1.5"
        {...input}
      />
      {error ? (
        <p id={errorId} className="mt-1 text-xs text-rose-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function QuoteResult({ state }: { state: Extract<QuoteFormState, { status: 'success' }> }) {
  const { quote, values } = state;
  const couponTyped = values.couponCode.trim() !== '';
  return (
    <div className="space-y-5">
      <div>
        <p className="label">Tổng mỗi tháng</p>
        <p className="mt-1 text-4xl font-bold tracking-tight text-white">
          {formatUsd(quote.totalUsd)}
        </p>
        <p className="mt-1 text-sm text-slate-400">≈ {formatVnd(quote.totalVnd)}</p>
      </div>

      <dl className="divide-y divide-slate-800 text-sm">
        <Row term="Phí gói" value={formatUsd(quote.baseAmountUsd)} />
        <Row term="Phí vượt mức" value={formatUsd(quote.overageAmountUsd)} />
        <Row term="Tạm tính" value={formatUsd(quote.subtotalUsd)} />
        <Row
          term={quote.appliedCouponCode ? `Giảm giá (${quote.appliedCouponCode})` : 'Giảm giá'}
          value={`−${formatUsd(quote.discountUsd)}`}
        />
        <Row term="VAT 10%" value={formatUsd(quote.vatUsd)} />
      </dl>

      {couponTyped && !quote.appliedCouponCode ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Mã &quot;{values.couponCode.trim().toUpperCase()}&quot; không dùng được (không tồn tại, đã
          hết hạn hoặc hết lượt), nên báo giá chưa trừ giảm giá.
        </p>
      ) : null}

      <div>
        <p className="label mb-2">Chi tiết theo bậc</p>
        <table className="w-full text-left text-xs">
          <thead className="text-slate-400">
            <tr>
              <th className="py-1.5 font-medium">Bậc</th>
              <th className="py-1.5 text-right font-medium">Request</th>
              <th className="py-1.5 text-right font-medium">Đơn giá</th>
              <th className="py-1.5 text-right font-medium">Thành tiền</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-slate-200">
            {quote.tierBreakdown.map((line) => (
              <tr key={line.tier}>
                <td className="py-1.5">{line.tier}</td>
                <td className="py-1.5 text-right tabular-nums">{formatCount(line.calls)}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {formatUnitUsd(line.unitPriceUsd)}
                </td>
                <td className="py-1.5 text-right tabular-nums">{formatUsd(line.amountUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Row({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex justify-between py-2">
      <dt className="text-slate-400">{term}</dt>
      <dd className="tabular-nums text-slate-100">{value}</dd>
    </div>
  );
}
