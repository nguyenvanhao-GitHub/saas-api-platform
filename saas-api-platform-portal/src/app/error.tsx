'use client';

/** Unexpected render errors; expected API failures are shown inline by each page. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest =
    error && typeof error === 'object' && 'digest' in error && typeof error.digest === 'string'
      ? error.digest
      : null;

  return (
    <div className="container-page py-24 text-center">
      <h1 className="text-3xl font-bold text-white">Đã có lỗi xảy ra</h1>
      <p className="mt-3 text-slate-400">
        Vui lòng thử lại.
        {digest ? (
          <>
            {' '}
            Nếu lỗi lặp lại, hãy gửi mã <code className="font-mono text-brand-200">
              {digest}
            </code>{' '}
            cho chúng tôi.
          </>
        ) : null}
      </p>
      <button type="button" onClick={() => retry()} className="btn-primary mt-8">
        Thử lại
      </button>
    </div>
  );
}
