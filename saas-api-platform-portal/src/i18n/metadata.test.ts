import { describe, expect, it } from 'vitest';
import { DOC_SLUGS } from '@/content/docs';
import sitemap from '@/app/sitemap';
import { config } from '@/lib/config';
import { LOCALES } from './locales';
import { alternates } from './metadata';

describe('alternates', () => {
  it('names languages without a country and lets x-default choose', () => {
    expect(alternates('zh', '/pricing')).toEqual({
      canonical: '/zh/pricing',
      languages: {
        vi: '/vi/pricing',
        en: '/en/pricing',
        ja: '/ja/pricing',
        ko: '/ko/pricing',
        'zh-Hans': '/zh/pricing',
        'x-default': '/pricing',
      },
    });
    expect(alternates('vi', '/')).toMatchObject({
      canonical: '/vi',
      languages: { en: '/en', 'x-default': '/' },
    });
  });
});

describe('sitemap', () => {
  const entries = sitemap();

  it('lists every public page in every language with the same links as the page', () => {
    // Home, pricing, docs index and status, plus the docs.
    expect(entries).toHaveLength((4 + DOC_SLUGS.length) * LOCALES.length);
    const page = entries.find((entry) => entry.url === `${config.siteUrl}/ko/docs/webhooks`);
    expect(page?.alternates?.languages).toMatchObject({
      'zh-Hans': `${config.siteUrl}/zh/docs/webhooks`,
      'x-default': `${config.siteUrl}/docs/webhooks`,
    });
  });

  it('leaves out the legal drafts', () => {
    expect(entries.filter((entry) => /terms|privacy/.test(entry.url))).toEqual([]);
  });
});
