'use client';

import { useParams } from 'next/navigation';
import { DEFAULT_LOCALE, hasLocale, type Locale } from '@/i18n/locales';
import { config } from '@/lib/config';

type Texts = Record<'title' | 'retry' | 'tryAgain' | 'code' | 'contact', string>;

/** Kept here: error boundaries are client components and cannot load the server dictionaries. */
const TEXTS: Record<Locale, Texts> = {
  vi: {
    title: 'Đã có lỗi xảy ra',
    tryAgain: 'Vui lòng thử lại.',
    code: 'Mã lỗi:',
    contact: 'Nếu lỗi lặp lại, hãy viết tới {email}.',
    retry: 'Thử lại',
  },
  en: {
    title: 'Something went wrong',
    tryAgain: 'Please try again.',
    code: 'Error code:',
    contact: 'If it happens again, write to {email}.',
    retry: 'Try again',
  },
  ja: {
    title: 'エラーが発生しました',
    tryAgain: 'もう一度お試しください。',
    code: 'エラーコード:',
    contact: '繰り返し発生する場合は、{email} までご連絡ください。',
    retry: '再試行',
  },
  ko: {
    title: '오류가 발생했습니다',
    tryAgain: '다시 시도해 주세요.',
    code: '오류 코드:',
    contact: '오류가 반복되면 다음 주소로 알려 주세요: {email}',
    retry: '다시 시도',
  },
  zh: {
    title: '出现错误',
    tryAgain: '请重试。',
    code: '错误代码：',
    contact: '如果反复出现，请联系 {email}。',
    retry: '重试',
  },
};

/** Unexpected render errors; expected API failures are shown inline by each page. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const params = useParams<{ lang: string }>();
  const t = TEXTS[hasLocale(params.lang) ? params.lang : DEFAULT_LOCALE];
  const digest =
    error && typeof error === 'object' && 'digest' in error && typeof error.digest === 'string'
      ? error.digest
      : null;
  const [before, after] = t.contact.split('{email}');

  return (
    <div className="container-page py-24 text-center">
      <h1 className="text-3xl font-bold text-white">{t.title}</h1>
      <p className="mt-3 text-slate-400">
        {t.tryAgain}
        {digest ? (
          <>
            {' '}
            {t.code} <code className="font-mono text-brand-200">{digest}</code>
          </>
        ) : null}
      </p>
      {config.supportEmail ? (
        <p className="mt-1 text-slate-400">
          {before}
          <a
            href={`mailto:${config.supportEmail}`}
            className="text-brand-300 underline-offset-2 hover:underline"
          >
            {config.supportEmail}
          </a>
          {after}
        </p>
      ) : null}
      <button type="button" onClick={() => retry()} className="btn-primary mt-8">
        {t.retry}
      </button>
    </div>
  );
}
