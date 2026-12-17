import type { MetadataRoute } from 'next';
import { DOC_SLUGS } from '@/content/docs';
import { LOCALE_TAGS, LOCALES, localePath } from '@/i18n/locales';
import { config } from '@/lib/config';

/** One entry per page and language, each listing its translations (hreflang). */
export default function sitemap(): MetadataRoute.Sitemap {
  const paths: Array<[string, number]> = [
    ['/', 1],
    ['/pricing', 0.8],
    ['/docs', 0.8],
    ...DOC_SLUGS.map((slug): [string, number] => [`/docs/${slug}`, 0.6]),
    ['/status', 0.3],
  ];
  const url = (path: string) => new URL(path, config.siteUrl).toString();
  return paths.flatMap(([path, priority]) =>
    LOCALES.map((lang) => ({
      url: url(localePath(lang, path)),
      priority,
      alternates: {
        languages: Object.fromEntries(
          LOCALES.map((other) => [LOCALE_TAGS[other], url(localePath(other, path))]),
        ),
      },
    })),
  );
}
