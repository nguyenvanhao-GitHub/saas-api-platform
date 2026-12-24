import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LEGAL_META, LEGAL_SLUGS, legalMetadata, type LegalSlug } from '@/content/legal';
import { getDictionary } from '@/i18n/get-dictionary';
import { type Locale, LOCALES } from '@/i18n/locales';
import { LegalPage } from './legal-page';

const settings = vi.hoisted(() => ({ supportEmail: '' }));
vi.mock('@/lib/config', () => ({ config: settings }));

async function open(lang: Locale, slug: LegalSlug) {
  const t = (await getDictionary(lang)).legal;
  return { t, ...render(<LegalPage lang={lang} slug={slug} t={t} />) };
}

beforeEach(() => {
  settings.supportEmail = '';
});

describe.each(LOCALES)('legal pages in %s', (lang) => {
  it.each(LEGAL_SLUGS)('%s says that it is a draft and which language counts', async (slug) => {
    const { t } = await open(lang, slug);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      LEGAL_META[lang][slug].title,
    );
    const note = within(screen.getByRole('note'));
    expect(note.getByText(t.draftTitle)).toBeTruthy();
    expect(note.getByText(t.draft)).toBeTruthy();
    expect(note.getByText(t.prevailing)).toBeTruthy();
  });

  it('has every part of the Vietnamese version', async () => {
    for (const slug of LEGAL_SLUGS) {
      const counts = async (language: Locale) => {
        const { container, unmount } = await open(language, slug);
        const found = ['h2', 'p', 'li', 'tr'].map((tag) => container.querySelectorAll(tag).length);
        unmount();
        return found;
      };
      expect(await counts(lang), slug).toEqual(await counts('vi'));
    }
  });

  it('names what the browser stores and who outside receives data', async () => {
    const { container } = await open(lang, 'privacy');
    const names = [...container.querySelectorAll('code')].map((code) => code.textContent);
    expect(names).toEqual(['NEXT_LOCALE', 'refresh_token', 'saas_lang', 'saas_reloaded_at']);
    expect(container.textContent).toContain('Google');
    expect(container.textContent).toContain('img.vietqr.io');
  });

  it('shows the support address only when one is set', async () => {
    for (const slug of LEGAL_SLUGS) {
      const without = await open(lang, slug);
      expect(screen.queryByRole('link')).toBeNull();
      without.unmount();

      settings.supportEmail = 'help@example.com';
      const { unmount } = await open(lang, slug);
      const link = screen.getByRole('link', { name: 'help@example.com' });
      expect(link.getAttribute('href')).toBe('mailto:help@example.com');
      unmount();
      settings.supportEmail = '';
    }
  });
});

describe('legalMetadata', () => {
  it('keeps the drafts out of search engines', () => {
    expect(legalMetadata('ja', 'terms')).toMatchObject({
      title: '利用規約',
      robots: { index: false },
      alternates: { canonical: '/ja/terms' },
    });
  });

  it('is empty for an unknown language', () => {
    expect(legalMetadata('fr', 'privacy')).toEqual({});
  });
});
