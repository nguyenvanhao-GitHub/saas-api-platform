const KEY = 'saas_reloaded_at';
const AGAIN_AFTER_MS = 30_000;

/** What Chrome, Firefox and Safari say when the file of a lazy page is gone. */
const FILE_GONE = /dynamically imported module|importing a module script failed|loading chunk/i;

/**
 * After a release the files of the old version are gone, and a tab that is still open cannot
 * load its next page. Loading the document again gets the new version. If that did not help a
 * moment ago, the user must see the error instead of a page that reloads for ever.
 *
 * @returns whether the browser is on its way to the new version
 */
export function reloadStalePage(
  error: unknown,
  url: string,
  storage: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage,
  open: (url: string) => void = (to) => window.location.assign(to),
): boolean {
  if (!FILE_GONE.test(String((error as Error | null)?.message ?? error))) return false;
  const now = Date.now();
  if (now - Number(storage.getItem(KEY)) < AGAIN_AFTER_MS) return false;
  storage.setItem(KEY, String(now));
  open(url);
  return true;
}
