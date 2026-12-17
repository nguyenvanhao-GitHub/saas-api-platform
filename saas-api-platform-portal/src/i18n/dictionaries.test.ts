import { describe, expect, it } from 'vitest';
import { DOC_SLUGS, docsFor } from '@/content/docs';
import en from './dictionaries/en.json';
import ja from './dictionaries/ja.json';
import ko from './dictionaries/ko.json';
import vi from './dictionaries/vi.json';
import zh from './dictionaries/zh.json';
import { LOCALES } from './locales';

const dictionaries = { vi, en, ja, ko, zh };

/** Every leaf as "path.to.key" → text. */
function flatten(value: unknown, prefix = ''): Record<string, string> {
  if (typeof value === 'string') return { [prefix]: value };
  return Object.entries(value as Record<string, unknown>).reduce<Record<string, string>>(
    (all, [key, child]) => ({ ...all, ...flatten(child, prefix ? `${prefix}.${key}` : key) }),
    {},
  );
}

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
/** Shown as written (a URL template such as /gw/{organization}/…), never passed to format(). */
const literal = (key: string) => key.startsWith('home.pipeline.');
const reference = flatten(vi);

describe('dictionaries', () => {
  it.each(LOCALES)('%s has exactly the keys of the Vietnamese dictionary', (lang) => {
    expect(Object.keys(flatten(dictionaries[lang])).sort()).toEqual(Object.keys(reference).sort());
  });

  it.each(LOCALES)('%s keeps every placeholder and leaves no text empty', (lang) => {
    const texts = flatten(dictionaries[lang]);
    for (const [key, text] of Object.entries(reference)) {
      if (!literal(key)) expect(placeholders(texts[key]), key).toEqual(placeholders(text));
      expect(texts[key].trim(), key).not.toBe('');
    }
  });

  it('keeps arrays the same length so lists line up', () => {
    for (const lang of LOCALES) {
      expect(dictionaries[lang].home.pipeline).toHaveLength(vi.home.pipeline.length);
      expect(dictionaries[lang].home.features).toHaveLength(vi.home.features.length);
    }
  });
});

describe('docs', () => {
  it.each(LOCALES)('%s has a title and description for every page', (lang) => {
    const docs = docsFor(lang);
    expect(docs.map((doc) => doc.slug)).toEqual([...DOC_SLUGS]);
    for (const doc of docs) {
      expect(doc.title).not.toBe('');
      expect(doc.description).not.toBe('');
    }
  });

  it('translates titles rather than repeating the Vietnamese ones', () => {
    const viTitles = docsFor('vi').map((doc) => doc.title);
    for (const lang of LOCALES.filter((l) => l !== 'vi')) {
      for (const doc of docsFor(lang)) expect(viTitles).not.toContain(doc.title);
    }
  });
});
