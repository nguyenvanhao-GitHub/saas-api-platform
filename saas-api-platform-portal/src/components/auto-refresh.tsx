'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Fetches the open page again every `seconds`, so its figures do not grow old. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      // Offline, a refresh would replace the page with the browser's own error page.
      if (navigator.onLine) router.refresh();
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
