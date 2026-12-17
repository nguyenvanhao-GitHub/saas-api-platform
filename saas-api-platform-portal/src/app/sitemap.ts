import type { MetadataRoute } from 'next';
import { DOCS } from '@/content/docs';
import { config } from '@/lib/config';

export default function sitemap(): MetadataRoute.Sitemap {
  const page = (path: string, priority: number): MetadataRoute.Sitemap[number] => ({
    url: new URL(path, config.siteUrl).toString(),
    priority,
  });
  return [
    page('/', 1),
    page('/pricing', 0.8),
    page('/docs', 0.8),
    ...DOCS.map((doc) => page(`/docs/${doc.slug}`, 0.6)),
    page('/status', 0.3),
  ];
}
