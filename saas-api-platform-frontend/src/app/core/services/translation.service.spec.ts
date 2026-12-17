import { TestBed } from '@angular/core/testing';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { Language, TranslationService } from './translation.service';

/** Every i18n key written literally in the console, e.g. t('nav.dashboard'). */
function keysUsedInSource(dir: string, found = new Set<string>()): Set<string> {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) keysUsedInSource(path, found);
    else if (path.endsWith('.ts') && !path.endsWith('.spec.ts')) {
      for (const match of readFileSync(path, 'utf8').matchAll(/\bt\('([a-z0-9_.]+)'\)/g)) {
        found.add(match[1]);
      }
    }
  }
  return found;
}

describe('TranslationService', () => {
  let i18n: TranslationService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    i18n = TestBed.inject(TranslationService);
  });

  it.each<Language>(['vi', 'en'])(
    'has a %s text for every key the console uses (no raw keys on screen)',
    (lang) => {
      i18n.setLanguage(lang);
      const used = keysUsedInSource(join(__dirname, '..', '..'));
      expect(used.size).toBeGreaterThan(100);
      const missing = [...used].filter((key) => i18n.t(key) === key);
      expect(missing).toEqual([]);
    },
  );

  it('defaults to Vietnamese and remembers the chosen language', () => {
    expect(i18n.currentLang()).toBe('vi');
    i18n.toggleLanguage();
    expect(i18n.currentLang()).toBe('en');
    expect(localStorage.getItem('saas_lang')).toBe('en');
  });

  it('falls back to the key itself for an unknown key', () => {
    expect(i18n.t('does.not.exist')).toBe('does.not.exist');
  });
});
