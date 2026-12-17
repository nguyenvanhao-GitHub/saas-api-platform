import { Injectable, signal } from '@angular/core';

export type Language = 'vi' | 'en';
type Dictionary = Record<string, string>;

const STORAGE_KEY = 'saas_lang';

/** Each language is its own chunk, loaded when it is first needed. */
const LOADERS: Record<Language, () => Promise<{ default: Dictionary }>> = {
  vi: () => import('../i18n/vi.json'),
  en: () => import('../i18n/en.json'),
};

function storedLanguage(): Language {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'en' ? 'en' : 'vi';
  } catch {
    return 'vi';
  }
}

/**
 * Console texts in Vietnamese and English. The dictionaries live in
 * `core/i18n/*.json`; the stored language is loaded before the first render
 * (APP_INITIALIZER), the other one only if the user switches to it.
 */
@Injectable({ providedIn: 'root' })
export class TranslationService {
  readonly currentLang = signal<Language>(storedLanguage());
  private readonly dictionaries = signal<Partial<Record<Language, Dictionary>>>({});

  init(): Promise<void> {
    return this.load(this.currentLang());
  }

  /** The text for `key` in the current language, or the key itself when unknown. */
  readonly t = (key: string): string => this.dictionaries()[this.currentLang()]?.[key] ?? key;

  async setLanguage(lang: Language): Promise<void> {
    await this.load(lang);
    this.currentLang.set(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Private mode or storage disabled: the choice lasts for this tab only.
    }
  }

  toggleLanguage(): Promise<void> {
    return this.setLanguage(this.currentLang() === 'vi' ? 'en' : 'vi');
  }

  private async load(lang: Language): Promise<void> {
    if (this.dictionaries()[lang]) return;
    const { default: dictionary } = await LOADERS[lang]();
    this.dictionaries.update((loaded) => ({ ...loaded, [lang]: dictionary }));
  }
}
