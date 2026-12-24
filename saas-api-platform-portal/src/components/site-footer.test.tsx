import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import en from '@/i18n/dictionaries/en.json';
import ko from '@/i18n/dictionaries/ko.json';
import { SiteFooter } from './site-footer';

const settings = vi.hoisted(() => ({ supportEmail: '', gatewayOrigin: 'http://gateway.test' }));
vi.mock('@/lib/config', () => ({ config: settings }));

describe('SiteFooter', () => {
  beforeEach(() => {
    settings.supportEmail = '';
  });

  it('links the legal pages in the language of the page', () => {
    render(<SiteFooter lang="ko" t={ko} />);
    expect(screen.getByRole('link', { name: '이용약관' }).getAttribute('href')).toBe('/ko/terms');
    expect(screen.getByRole('link', { name: '개인정보 처리방침' }).getAttribute('href')).toBe(
      '/ko/privacy',
    );
  });

  it('shows the support address only when one is set', () => {
    const { rerender } = render(<SiteFooter lang="en" t={en} />);
    expect(screen.queryByText(/Support/)).toBeNull();

    settings.supportEmail = 'help@example.com';
    rerender(<SiteFooter lang="en" t={{ ...en }} />);
    const link = screen.getByRole('link', { name: 'Support: help@example.com' });
    expect(link.getAttribute('href')).toBe('mailto:help@example.com');
  });

  it('claims no open-source licence', () => {
    render(<SiteFooter lang="en" t={en} />);
    expect(document.body.textContent).not.toMatch(/open.source/i);
  });
});
