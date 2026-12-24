'use client';

import { useActionState, useEffect, useRef, type InputHTMLAttributes } from 'react';
import type vi from '@/i18n/dictionaries/vi.json';
import { format } from '@/i18n/format-message';
import type { Locale } from '@/i18n/locales';
import { formatCount, formatUnitUsd, formatUsd, formatVnd } from '@/lib/format';
import type { QuoteFormState } from './quote-form';
import { formValues, initialQuoteState, PLAN_TYPES } from './quote-form';

type Action = (state: QuoteFormState, formData: FormData) => Promise<QuoteFormState>;
export type EstimatorTexts = (typeof vi)['estimator'];

/**
 * Price estimator. The action is passed in as a prop so tests can supply a
 * fake one; the page passes the real Server Action. Texts come from the
 * page's dictionary, so no translations ship to the browser beyond these.
 */
export function QuoteEstimator({
  action,
  lang,
  t,
  promoCode,
}: {
  action: Action;
  lang: Locale;
  t: EstimatorTexts;
  /** Suggested in the coupon field; empty when there is none. */
  promoCode?: string;
}) {
  // Offline, or after a new version of the site, the action itself fails. Uncaught,
  // that would replace the whole page with the error page.
  const submit: Action = async (previous, form) => {
    try {
      return await action(previous, form);
    } catch {
      return { status: 'error', values: formValues(form), message: t.noAnswer };
    }
  };
  const [state, formAction, pending] = useActionState(submit, initialQuoteState);
  const formRef = useRef<HTMLFormElement>(null);
  const fieldError = (name: string) =>
    state.status === 'invalid' ? state.fieldErrors[name] : undefined;

  useEffect(() => {
    if (state.status === 'invalid') {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
  }, [state]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <form ref={formRef} action={formAction} className="card space-y-5 p-6" noValidate>
        <input type="hidden" name="lang" value={lang} />
        <fieldset>
          <legend className="label">{t.planType}</legend>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {PLAN_TYPES.map((plan) => (
              <label
                key={plan}
                className="cursor-pointer rounded-xl border border-slate-700 px-3 py-2.5 text-center has-[:checked]:border-brand-500 has-[:checked]:bg-brand-500/10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-400"
              >
                <input
                  type="radio"
                  name="planType"
                  value={plan}
                  defaultChecked={state.values.planType === plan}
                  className="sr-only"
                />
                <span className="block text-sm font-semibold text-white">{t.plans[plan].name}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-slate-400">
                  {t.plans[plan].hint}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <Field
          label={t.basePrice}
          name="basePriceUsd"
          inputMode="decimal"
          defaultValue={state.values.basePriceUsd}
          error={fieldError('basePriceUsd')}
        />
        <Field
          label={t.requests}
          name="requestsUsed"
          inputMode="numeric"
          defaultValue={state.values.requestsUsed}
          error={fieldError('requestsUsed')}
        />
        <Field
          label={t.coupon}
          name="couponCode"
          placeholder={promoCode}
          defaultValue={state.values.couponCode}
          error={fieldError('couponCode')}
        />

        <button type="submit" disabled={pending} className="btn-primary w-full">
          {pending ? t.calculating : t.calculate}
        </button>
      </form>

      <section aria-live="polite" aria-label={t.resultLabel} className="card p-6">
        {state.status === 'success' ? (
          <QuoteResult state={state} lang={lang} t={t} />
        ) : state.status === 'error' ? (
          <p role="alert" className="text-sm text-rose-300">
            {state.message}
          </p>
        ) : (
          <p className="text-sm text-slate-400">{t.intro}</p>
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

function QuoteResult({
  state,
  lang,
  t,
}: {
  state: Extract<QuoteFormState, { status: 'success' }>;
  lang: Locale;
  t: EstimatorTexts;
}) {
  const { quote, values } = state;
  const tierNames: Record<string, string> = t.tierNames;
  const couponTyped = values.couponCode.trim() !== '';
  return (
    <div className="space-y-5">
      <div>
        <p className="label">{t.totalPerMonth}</p>
        <p className="mt-1 text-4xl font-bold tracking-tight text-white">
          {formatUsd(quote.totalUsd, lang)}
        </p>
        <p className="mt-1 text-sm text-slate-400">≈ {formatVnd(quote.totalVnd, lang)}</p>
      </div>

      <dl className="divide-y divide-slate-800 text-sm">
        <Row term={t.base} value={formatUsd(quote.baseAmountUsd, lang)} />
        <Row term={t.overage} value={formatUsd(quote.overageAmountUsd, lang)} />
        <Row term={t.subtotal} value={formatUsd(quote.subtotalUsd, lang)} />
        <Row
          term={
            quote.appliedCouponCode
              ? format(t.discountWithCode, { code: quote.appliedCouponCode })
              : t.discount
          }
          value={`−${formatUsd(quote.discountUsd, lang)}`}
        />
        <Row term={t.vat} value={formatUsd(quote.vatUsd, lang)} />
      </dl>

      {couponTyped && !quote.appliedCouponCode ? (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {format(t.couponNotApplied, { code: values.couponCode.trim().toUpperCase() })}
        </p>
      ) : null}

      <div>
        <p className="label mb-2">{t.tiers}</p>
        <table className="w-full text-left text-xs">
          <thead className="text-slate-400">
            <tr>
              <th className="py-1.5 font-medium">{t.thTier}</th>
              <th className="py-1.5 text-right font-medium">{t.thRequests}</th>
              <th className="py-1.5 text-right font-medium">{t.thUnit}</th>
              <th className="py-1.5 text-right font-medium">{t.thAmount}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-slate-200">
            {quote.tierBreakdown.map((line) => (
              <tr key={line.code}>
                <td className="py-1.5">{tierNames[line.code] ?? line.tier}</td>
                <td className="py-1.5 text-right tabular-nums">{formatCount(line.calls, lang)}</td>
                <td className="py-1.5 text-right tabular-nums">
                  {formatUnitUsd(line.unitPriceUsd, lang)}
                </td>
                <td className="py-1.5 text-right tabular-nums">
                  {formatUsd(line.amountUsd, lang)}
                </td>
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
