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
  const toast = { success: jest.fn(), failure: jest.fn(), info: jest.fn(), warning: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [ApiKeysPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { can: () => true } },
        { provide: ToastService, useValue: toast },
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
    submit();

    const sent = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/api-keys'));
    const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
    expect(sent.request.body.expiresAt).toBe(endOfDay.toISOString());
  });

  const submit = () => fixture.nativeElement.querySelector('[type=submit]').click();
  function click(label: string): void {
    const buttons = [...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[];
    buttons.find((b) => b.textContent?.trim() === label)!.click();
    fixture.detectChanges();
  }
  function type(field: string, value: string): void {
    const input = fixture.nativeElement.querySelector(`input[formControlName=${field}]`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  it('changes a key in place, and keeps the hour at which it ends', () => {
    const ends = new Date(Date.now() + 3 * DAY).toISOString();
    load([key('Backend', { expiresAt: ends, ipWhitelist: '203.0.113.0/24' })]);
    expect(row('Backend')).toContain('keys.only_from');
    click('common.edit');
    type('ipWhitelist', '203.0.113.0/24, 198.51.100.7');
    type('rateLimitPerMinute', '120');
    submit();
    const sent = http.expectOne((r) => r.method === 'PATCH' && r.url.endsWith('/api-keys/Backend'));
    expect(sent.request.body).toEqual({
      keyName: 'Backend',
      rateLimitPerMinute: 120,
      allowedApis: [],
      ipWhitelist: '203.0.113.0/24, 198.51.100.7',
    });
    sent.flush({ data: key('Backend', { rateLimitPerMinute: 120 }) });
    expect(toast.success).toHaveBeenCalledWith('keys.updated');

    fixture.detectChanges();
    click('common.edit');
    type('expiresAt', '');
    submit();
    // The new key object has no end, so nothing changed; the first one had one to remove.
    expect(http.expectOne((r) => r.method === 'PATCH').request.body).not.toHaveProperty(
      'expiresAt',
    );
  });

  it('can take the end of a key away', () => {
    load([key('Backend', { expiresAt: new Date(Date.now() + DAY).toISOString() })]);
    click('common.edit');
    type('expiresAt', '');
    submit();
    expect(http.expectOne((r) => r.method === 'PATCH').request.body.expiresAt).toBeNull();
  });

  it('sends no list of addresses that the gateway cannot read', () => {
    load([]);
    click('keys.create_btn');
    type('keyName', 'Backend');
    type('ipWhitelist', '1.2.3.4; 5.6.7.8');
    submit();
    http.expectNone((r) => r.method === 'POST');
    type('ipWhitelist', '1.2.3.4, 5.6.7.8');
    type('rateLimitPerMinute', '100001');
    submit();
    http.expectNone((r) => r.method === 'POST');
    type('rateLimitPerMinute', '100000');
    submit();
    http.expectOne((r) => r.method === 'POST');
  });

  it('says so when the browser does not copy a key that is shown once', async () => {
    load([]);
    click('keys.create_btn');
    type('keyName', 'Backend');
    submit();
    http.expectOne((r) => r.method === 'POST').flush({ data: { ...key('Backend'), apiKey: 'k' } });
    fixture.detectChanges();
    // jsdom has no clipboard, like a page served without HTTPS.
    click('btn.copy');
    await Promise.resolve();
    expect(toast.warning).toHaveBeenCalledWith('common.copy_failed');
    expect(toast.info).not.toHaveBeenCalled();
  });
});
