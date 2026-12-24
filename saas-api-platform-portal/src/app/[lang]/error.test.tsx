import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ErrorPage from './error';

const settings = vi.hoisted(() => ({ supportEmail: '' }));
vi.mock('@/lib/config', () => ({ config: settings }));
vi.mock('next/navigation', () => ({ useParams: () => ({ lang: 'en' }) }));

const error = Object.assign(new Error('boom'), { digest: '1234567' });

describe('ErrorPage', () => {
  beforeEach(() => {
    settings.supportEmail = '';
  });

  it('shows the code and tries again on request', async () => {
    const retry = vi.fn();
    render(<ErrorPage error={error} retry={retry} />);
    expect(screen.getByText('1234567')).toBeTruthy();
    // Without an address there is nobody to write to.
    expect(screen.queryByText(/write to/)).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('names the support address when one is set', () => {
    settings.supportEmail = 'help@example.com';
    render(<ErrorPage error={error} retry={() => {}} />);
    const link = screen.getByRole('link', { name: 'help@example.com' });
    expect(link.getAttribute('href')).toBe('mailto:help@example.com');
  });
});
