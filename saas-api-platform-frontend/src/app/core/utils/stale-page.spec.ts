import { reloadStalePage } from './stale-page';

describe('reloadStalePage', () => {
  const gone = new TypeError(
    'Failed to fetch dynamically imported module: https://console.example.com/chunk-A1B2.js',
  );
  let kept: Record<string, string>;
  const storage = {
    getItem: (key: string) => kept[key] ?? null,
    setItem: (key: string, value: string) => {
      kept[key] = value;
    },
  };
  const open = jest.fn();
  const reload = (error: unknown) => reloadStalePage(error, '/invoices', storage, open);

  beforeEach(() => {
    kept = {};
    open.mockClear();
    jest.useFakeTimers();
  });
  afterEach(() => jest.useRealTimers());

  it('opens the address again when the file of the page is gone, but never in a loop', () => {
    expect(reload(gone)).toBe(true);
    expect(open).toHaveBeenCalledWith('/invoices');
    expect(reload(gone)).toBe(false);
    // The next release, some time later.
    jest.advanceTimersByTime(60_000);
    expect(reload(gone)).toBe(true);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('leaves every other error alone', () => {
    expect(reload(new Error('Cannot read properties of null'))).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });
});
