import { Injectable, signal } from '@angular/core';

export const LANGUAGES = [
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'zh', label: '简体中文' },
] as const;
export type Language = (typeof LANGUAGES)[number]['code'];
type Dictionary = Record<string, string>;

const STORAGE_KEY = 'saas_lang';
const CODES = LANGUAGES.map((l) => l.code) as readonly string[];

/** Each language is its own chunk, loaded when it is first needed. */
const LOADERS: Record<Language, () => Promise<{ default: Dictionary }>> = {
  vi: () => import('../i18n/vi.json'),
  en: () => import('../i18n/en.json'),
  ja: () => import('../i18n/ja.json'),
  ko: () => import('../i18n/ko.json'),
  zh: () => import('../i18n/zh.json'),
};

/** Stored choice first, then the browser's languages, then Vietnamese. */
export function initialLanguage(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored && CODES.includes(stored)) return stored as Language;
  } catch {
    // Storage disabled: fall through to the browser languages.
  }
  const preferred = typeof navigator === 'undefined' ? [] : (navigator.languages ?? []);
  for (const tag of preferred) {
    const primary = tag.toLowerCase().split('-')[0];
    if (CODES.includes(primary)) return primary as Language;
  }
  return 'vi';
}

/**
 * Console texts in five languages. The dictionaries live in
 * `core/i18n/*.json`; the chosen language is loaded before the first render
 * (APP_INITIALIZER), the others only when the user switches to them. API
 * calls send the same language in Accept-Language.
 */
@Injectable({ providedIn: 'root' })
export class TranslationService {
  readonly languages = LANGUAGES;
  readonly currentLang = signal<Language>(initialLanguage());
  private readonly dictionaries = signal<Partial<Record<Language, Dictionary>>>({});

  async init(): Promise<void> {
    await this.load(this.currentLang());
    this.applyDocumentLanguage(this.currentLang());
  }

  /** The text for `key` in the current language with `{name}` filled from `params`. */
  readonly t = (key: string, params?: Record<string, string | number>): string => {
    const text =
      this.dictionaries()[this.currentLang()]?.[key] ?? this.dictionaries().vi?.[key] ?? key;
    if (!params) return text;
    return text.replace(/\{(\w+)\}/g, (match, name: string) =>
      name in params ? String(params[name]) : match,
    );
  };

  async setLanguage(lang: Language): Promise<void> {
    await this.load(lang);
    this.currentLang.set(lang);
    this.applyDocumentLanguage(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Private mode or storage disabled: the choice lasts for this tab only.
    }
  }

  private applyDocumentLanguage(lang: Language): void {
    if (typeof document !== 'undefined') document.documentElement.lang = lang;
  }

  private async load(lang: Language): Promise<void> {
    if (this.dictionaries()[lang]) return;
    const { default: dictionary } = await LOADERS[lang]();
    this.dictionaries.update((loaded) => ({ ...loaded, [lang]: dictionary }));
  }
}
