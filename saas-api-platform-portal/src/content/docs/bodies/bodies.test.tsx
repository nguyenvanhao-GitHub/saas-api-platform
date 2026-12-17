import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LOCALES } from '@/i18n/locales';
import { DOC_SLUGS } from '../index';
import { DOC_BODIES } from './index';

describe('doc bodies', () => {
  it.each(LOCALES)('%s links only to docs in the same language', (lang) => {
    for (const slug of DOC_SLUGS) {
      const Body = DOC_BODIES[lang][slug];
      const { container, unmount } = render(<Body />);
      expect(container.textContent?.length, slug).toBeGreaterThan(200);
      const internal = [...container.querySelectorAll('a')]
        .map((a) => a.getAttribute('href') ?? '')
        .filter((href) => href.startsWith('/'));
      for (const href of internal) expect(href, slug).toMatch(new RegExp(`^/${lang}/docs/`));
      unmount();
    }
  });
});
