import { describe, expect, it } from 'vitest';
import { hasLocale, localePath, negotiateLocale } from './locales';

describe('negotiateLocale', () => {
  it('picks the highest weighted language the site has', () => {
    expect(negotiateLocale('fr-FR,ja;q=0.8,en;q=0.9')).toBe('en');
    expect(negotiateLocale('ko-KR,ko;q=0.9')).toBe('ko');
  });

  it('matches regional variants by their primary subtag', () => {
    expect(negotiateLocale('zh-TW')).toBe('zh');
    expect(negotiateLocale('en-GB')).toBe('en');
  });

  it('falls back to Vietnamese', () => {
    expect(negotiateLocale(undefined)).toBe('vi');
    expect(negotiateLocale('')).toBe('vi');
    expect(negotiateLocale('fr,de;q=0.5')).toBe('vi');
    expect(negotiateLocale('ja;q=0')).toBe('vi');
  });
});

describe('locale paths', () => {
  it('recognises only the supported languages', () => {
    expect(hasLocale('ja')).toBe(true);
    expect(hasLocale('fr')).toBe(false);
    expect(hasLocale(undefined)).toBe(false);
  });

  it('prefixes a path with the language', () => {
    expect(localePath('ja')).toBe('/ja');
    expect(localePath('zh', '/docs/errors')).toBe('/zh/docs/errors');
  });
});
