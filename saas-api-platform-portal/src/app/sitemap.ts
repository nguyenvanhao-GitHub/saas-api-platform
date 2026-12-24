import type { MetadataRoute } from 'next';
import { DOC_SLUGS } from '@/content/docs';
import { LOCALES, localePath } from '@/i18n/locales';
import { languageLinks } from '@/i18n/metadata';
import { config } from '@/lib/config';

/**
 * One entry per page and language, each listing its translations (hreflang).
 * Terms and privacy stay out while they are drafts that search engines must not index.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const paths: Array<[string, number]> = [
    ['/', 1],
    ['/pricing', 0.8],
    ['/docs', 0.8],
    ...DOC_SLUGS.map((slug): [string, number] => [`/docs/${slug}`, 0.6]),
    ['/status', 0.3],
  ];
  const url = (path: string) => new URL(path, config.siteUrl).toString();
  return paths.flatMap(([path, priority]) => {
    const languages = Object.fromEntries(
      Object.entries(languageLinks(path)).map(([tag, href]) => [tag, url(href)]),
    );
    return LOCALES.map((lang) => ({
      url: url(localePath(lang, path)),
      priority,
      alternates: { languages },
    }));
  });
}
