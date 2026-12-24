import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LanguageMenu } from './language-menu';

const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => window.location.pathname,
}));

describe('LanguageMenu', () => {
  beforeEach(() => router.push.mockClear());

  it('opens the same page in the new language, query and section included', async () => {
    window.history.replaceState(null, '', '/vi/docs/errors?from=mail#codes');
    render(<LanguageMenu lang="vi" label="Ngôn ngữ" />);
    await userEvent.selectOptions(screen.getByLabelText('Ngôn ngữ'), 'ja');

    expect(router.push).toHaveBeenCalledWith('/ja/docs/errors?from=mail#codes');
    expect(document.cookie).toContain('NEXT_LOCALE=ja');
  });

  it('goes from one home page to the other', async () => {
    window.history.replaceState(null, '', '/vi');
    render(<LanguageMenu lang="vi" label="Ngôn ngữ" />);
    await userEvent.selectOptions(screen.getByLabelText('Ngôn ngữ'), 'en');

    expect(router.push).toHaveBeenCalledWith('/en');
  });
});
