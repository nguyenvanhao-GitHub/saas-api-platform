'use client';

import { useParams } from 'next/navigation';
import { DEFAULT_LOCALE, hasLocale, type Locale } from '@/i18n/locales';

/** Kept here: error boundaries are client components and cannot load the server dictionaries. */
const TEXTS: Record<Locale, { title: string; retry: string; tryAgain: string; send: string }> = {
  vi: {
    title: 'Đã có lỗi xảy ra',
    tryAgain: 'Vui lòng thử lại.',
    send: 'Nếu lỗi lặp lại, hãy gửi mã',
    retry: 'Thử lại',
  },
  en: {
    title: 'Something went wrong',
    tryAgain: 'Please try again.',
    send: 'If it happens again, send us the code',
    retry: 'Try again',
  },
  ja: {
    title: 'エラーが発生しました',
    tryAgain: 'もう一度お試しください。',
    send: '繰り返し発生する場合は、次のコードをお知らせください:',
    retry: '再試行',
  },
  ko: {
    title: '오류가 발생했습니다',
    tryAgain: '다시 시도해 주세요.',
    send: '오류가 반복되면 다음 코드를 알려 주세요:',
    retry: '다시 시도',
  },
  zh: {
    title: '出现错误',
    tryAgain: '请重试。',
    send: '如果反复出现，请把以下代码发给我们：',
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

  return (
    <div className="container-page py-24 text-center">
      <h1 className="text-3xl font-bold text-white">{t.title}</h1>
      <p className="mt-3 text-slate-400">
        {t.tryAgain}
        {digest ? (
          <>
            {' '}
            {t.send} <code className="font-mono text-brand-200">{digest}</code>
          </>
        ) : null}
      </p>
      <button type="button" onClick={() => retry()} className="btn-primary mt-8">
        {t.retry}
      </button>
    </div>
  );
}
