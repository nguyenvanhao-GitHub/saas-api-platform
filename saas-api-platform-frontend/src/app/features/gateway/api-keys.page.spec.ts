import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { TranslationService } from '../../core/services/translation.service';
import { ApiKeysPage } from './api-keys.page';

const DAY = 24 * 60 * 60 * 1000;

function key(keyName: string, overrides: object = {}) {
  return {
    id: keyName,
    keyName,
    maskedKey: 'sk_live_a1b2••••••••',
    createdBy: 'dev@acme.test',
    allowedApis: [],
    rateLimitPerMinute: 60,
    isActive: true,
    expiresAt: null,
    lastUsedAt: null,
    ...overrides,
  };
}

describe('ApiKeysPage', () => {
  let fixture: ComponentFixture<ApiKeysPage>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ApiKeysPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { can: () => true } },
        { provide: ToastService, useValue: { success: jest.fn(), error: jest.fn() } },
        { provide: TranslationService, useValue: { t: (k: string) => k, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ApiKeysPage);
  });

  afterEach(() => http.verify());

  function load(keys: object[]): void {
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/api-keys')).flush({ data: keys });
    http.expectOne((r) => r.url.endsWith('/upstream-apis')).flush({ data: [] });
    fixture.detectChanges();
  }

  const row = (name: string): string =>
    [...fixture.nativeElement.querySelectorAll('tbody tr')].find((tr: HTMLElement) =>
      tr.textContent?.includes(name),
    )?.textContent;

  it('does not call a key active once it has expired', () => {
    load([
      key('current', { expiresAt: new Date(Date.now() + DAY).toISOString() }),
      key('past', { expiresAt: new Date(Date.now() - DAY).toISOString() }),
      key('held', { isActive: false }),
    ]);
    expect(row('current')).toContain('keys.status_active');
    expect(row('held')).toContain('keys.status_paused');
    expect(row('past')).toContain('keys.status_expired');
    expect(row('past')).not.toContain('keys.status_active');
    // Pausing or resuming an expired key changes nothing; only revoking it is left.
    expect(row('past')).not.toContain('common.pause');
    expect(row('past')).toContain('keys.revoke');
  });

  it('keeps a new key working through the whole day picked as its last', () => {
    load([]);
    const buttons = [...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[];
    buttons.find((b) => b.textContent?.includes('keys.create_btn'))!.click();
    fixture.detectChanges();

    const date = fixture.nativeElement.querySelector('input[type=date]') as HTMLInputElement;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    expect(date.min).toBe(today);

    const name = fixture.nativeElement.querySelector('input[formControlName=keyName]');
    name.value = 'Backend';
    name.dispatchEvent(new Event('input'));
    date.value = today;
    date.dispatchEvent(new Event('input'));
    fixture.componentInstance.create();

    const sent = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/api-keys'));
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    expect(sent.request.body.expiresAt).toBe(endOfDay.toISOString());
  });
});
