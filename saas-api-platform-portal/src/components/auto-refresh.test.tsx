import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AutoRefresh } from './auto-refresh';

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

describe('AutoRefresh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    router.refresh.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('refreshes an open page at every interval and stops when it is left', () => {
    const { unmount } = render(<AutoRefresh seconds={60} />);
    vi.advanceTimersByTime(59_000);
    expect(router.refresh).not.toHaveBeenCalled();
    vi.advanceTimersByTime(61_000);
    expect(router.refresh).toHaveBeenCalledTimes(2);
    unmount();
    vi.advanceTimersByTime(60_000);
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  it('leaves the page alone while the visitor is offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<AutoRefresh seconds={60} />);
    vi.advanceTimersByTime(60_000);
    expect(router.refresh).not.toHaveBeenCalled();
  });
});
