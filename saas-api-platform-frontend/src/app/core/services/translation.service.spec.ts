import { TestBed } from '@angular/core/testing';
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import en from '../i18n/en.json';
import ja from '../i18n/ja.json';
import ko from '../i18n/ko.json';
import vi from '../i18n/vi.json';
import zh from '../i18n/zh.json';
import { AUDIT_ACTIONS, WEBHOOK_EVENTS } from '../models';
import { initialLanguage, Language, LANGUAGES, TranslationService } from './translation.service';

const DICTIONARIES: Record<Language, Record<string, string>> = { vi, en, ja, ko, zh };
const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđĐ]/;

function sourceFiles(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      if (!path.includes(join('core', 'i18n'))) sourceFiles(path, found);
    } else if (path.endsWith('.ts') && !path.endsWith('.spec.ts') && !path.endsWith('.d.ts')) {
      found.push(path);
    }
  }
  return found;
}

/** Every i18n key written literally in the console, e.g. t('nav.dashboard') or t('x', {...}). */
function keysUsedInSource(): Set<string> {
  const found = new Set<string>();
  for (const path of sourceFiles(join(__dirname, '..', '..'))) {
    for (const match of readFileSync(path, 'utf8').matchAll(/\bt\('([a-z0-9_.]+)'[,)]/g)) {
      found.add(match[1]);
    }
  }
  return found;
}

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe('TranslationService', () => {
  let i18n: TranslationService;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    i18n = TestBed.inject(TranslationService);
    await i18n.init();
  });

  it('knows a text for every key the console uses (no raw keys on screen)', () => {
    const used = keysUsedInSource();
    expect(used.size).toBeGreaterThan(300);
    expect([...used].filter((key) => !(key in vi))).toEqual([]);
  });

  it.each(LANGUAGES.map((l) => l.code))(
    '%s has every key, with the same placeholders as Vietnamese',
    (lang) => {
      const dictionary = DICTIONARIES[lang];
      expect(Object.keys(dictionary).sort()).toEqual(Object.keys(vi).sort());
      const broken = Object.keys(vi).filter(
        (key) =>
          placeholders(dictionary[key]).join() !== placeholders(vi[key as keyof typeof vi]).join(),
      );
      expect(broken).toEqual([]);
    },
  );

  it('knows a text for every code the API sends, so none is shown raw', () => {
    const codes = {
      role: ['OWNER', 'ADMIN', 'DEVELOPER', 'SUPPORT', 'VIEWER', 'USER'],
      plan: ['FIXED', 'METERED', 'TIERED'],
      account_status: ['ACTIVE', 'LOCKED'],
      member_status: ['ACTIVE', 'PENDING', 'REVOKED'],
      invoice_status: ['PENDING', 'PAID', 'FAILED', 'CANCELLED'],
      payment_status: ['SUCCESS', 'DUPLICATE_PAYMENT', 'REVIEW_REQUIRED', 'APPLIED', 'REFUNDED'],
      tier: ['FIXED', 'METERED_INCLUDED', 'METERED_OVERAGE', 'TIERED_1', 'TIERED_2', 'TIERED_3'],
      plan_status: ['ACTIVE', 'CANCELLED'],
      priority: ['URGENT', 'HIGH', 'MEDIUM', 'LOW'],
      rule: ['DENY', 'ALLOW'],
      webhook_status: ['ACTIVE', 'PAUSED'],
      webhook_event: [...WEBHOOK_EVENTS],
      role_hint: ['ADMIN', 'DEVELOPER', 'SUPPORT', 'VIEWER'],
      'support.sla': ['URGENT', 'HIGH', 'MEDIUM', 'LOW'],
      health: ['OPERATIONAL', 'DEGRADED', 'DOWN'],
      ticket_category: ['API_GATEWAY', 'BILLING', 'ACCOUNT', 'OTHER'],
      audit_action: AUDIT_ACTIONS,
    };
    const keys = Object.entries(codes).flatMap(([group, names]) =>
      names.map((name) => `${group}.${name}`),
    );
    expect(keys.filter((key) => !(key in vi))).toEqual([]);
  });

  it('knows a text for every kind of thing the audit log is about', () => {
    const backend = join(__dirname, '../../../../../saas-api-platform-backend/src');
    const kinds = sourceFiles(backend).flatMap((path) =>
      [...readFileSync(path, 'utf8').matchAll(/\bresourceType: '(\w+)'/g)].map((match) => match[1]),
    );
    expect(kinds.length).toBeGreaterThan(10);
    expect([...new Set(kinds)].filter((kind) => !(`audit_resource.${kind}` in vi))).toEqual([]);
  });

  it('leaves no Vietnamese text hard-coded outside the dictionaries', () => {
    const offenders = sourceFiles(join(__dirname, '..', '..')).filter((path) => {
      const lines = readFileSync(path, 'utf8').split('\n');
      // The language menu shows each language in its own name.
      return lines.some((line) => VIETNAMESE.test(line) && !line.includes("label: 'Tiếng Việt'"));
    });
    expect(offenders).toEqual([]);
  });

  it('switches language, remembers it and sets the document language', async () => {
    await i18n.setLanguage('ja');
    expect(i18n.currentLang()).toBe('ja');
    expect(i18n.t('nav.dashboard')).toBe('ダッシュボード');
    expect(localStorage.getItem('saas_lang')).toBe('ja');
    expect(document.documentElement.lang).toBe('ja');
  });

  it('fills placeholders', async () => {
    await i18n.setLanguage('en');
    expect(i18n.t('keys.confirm_revoke', { name: 'CI' })).toBe(
      'Revoke key "CI"? Every request using it will be refused immediately.',
    );
  });

  it('falls back to the key itself for an unknown key', () => {
    expect(i18n.t('does.not.exist')).toBe('does.not.exist');
  });
});

describe('initialLanguage', () => {
  const original = Object.getOwnPropertyDescriptor(window.navigator, 'languages');
  afterEach(() => {
    localStorage.clear();
    if (original) Object.defineProperty(window.navigator, 'languages', original);
  });

  function browserLanguages(list: string[]) {
    Object.defineProperty(window.navigator, 'languages', { value: list, configurable: true });
  }

  it('prefers the stored choice, then the browser languages, then Vietnamese', () => {
    browserLanguages(['ko-KR', 'en']);
    expect(initialLanguage()).toBe('ko');
    browserLanguages(['fr-FR', 'zh-CN']);
    expect(initialLanguage()).toBe('zh');
    browserLanguages(['fr-FR']);
    expect(initialLanguage()).toBe('vi');
    localStorage.setItem('saas_lang', 'en');
    expect(initialLanguage()).toBe('en');
  });
});
