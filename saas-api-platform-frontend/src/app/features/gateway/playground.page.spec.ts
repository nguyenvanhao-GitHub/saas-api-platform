import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/services/auth.service';
import { TranslationService } from '../../core/services/translation.service';
import { GatewayApiService } from './gateway-api.service';
import { PlaygroundPage } from './playground.page';

const KEY = `sk_live_${'a'.repeat(32)}`;
const t = (key: string, params?: object) => key + (params ? JSON.stringify(params) : '');

describe('PlaygroundPage', () => {
  let fixture: ComponentFixture<PlaygroundPage>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [PlaygroundPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { organization: () => ({ slug: 'acme' }) } },
        { provide: TranslationService, useValue: { t, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlaygroundPage);
    fixture.detectChanges();
    const api = { id: 'a-1', slug: 'fx', name: 'FX', isActive: true };
    http.expectOne((r) => r.url.endsWith('/upstream-apis')).flush({ data: [api] });
    fixture.detectChanges();
  });
  afterEach(() => http.verify());

  const text = () => fixture.nativeElement.textContent as string;
  const button = (label: string): HTMLButtonElement =>
    [...fixture.nativeElement.querySelectorAll('button')].find(
      (b: HTMLButtonElement) => b.textContent!.trim() === label,
    );
  function useKey(value: string): void {
    const field = fixture.nativeElement.querySelector('input[type=password]');
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }
  const calls = () => http.match((r) => r.url.includes('/gw/acme/fx'));

  it('takes only a full key and explains why a masked one does not work', () => {
    useKey('sk_live_a1b2••••••••');
    expect(button('pg.send').disabled).toBe(true);
    expect(text()).toContain('pg.key_hint');
    useKey(` ${KEY} `);
    expect(text()).not.toContain('pg.key_hint');
    button('pg.send').click();
    const [call] = calls();
    expect(call.request.headers.get('X-API-KEY')).toBe(KEY);
    call.flush('{"rate":1}');
    fixture.detectChanges();
    expect(text()).toContain('"rate": 1');
  });

  it('works again after a request that could not even be sent', () => {
    jest.spyOn(TestBed.inject(GatewayApiService), 'call').mockImplementationOnce(() => {
      throw new TypeError('Invalid header value');
    });
    useKey(KEY);
    button('pg.send').click();
    fixture.detectChanges();
    expect(text()).toContain('pg.failed');
    expect(button('pg.send').disabled).toBe(false);
  });

  it('says that there was no answer instead of showing a browser event', () => {
    useKey(KEY);
    button('pg.send').click();
    calls()[0].error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(text()).toContain('pg.no_answer');
    expect(text()).not.toContain('isTrusted');
  });

  it('sends nothing more, and bills nothing more, after "Stop" or once the page is left', () => {
    useKey(KEY);
    button('pg.burst').click();
    calls()[0].flush('{}');
    calls()[0].flush('', { status: 429, statusText: 'Too Many Requests' });
    fixture.detectChanges();
    const third = calls()[0];
    button('pg.stop').click();
    fixture.detectChanges();
    expect(third.cancelled).toBe(true);
    expect(text()).toContain('"n":2,"ok":1,"limited":1,"other":0');

    button('pg.burst').click();
    const next = calls()[0];
    fixture.destroy();
    expect(next.cancelled).toBe(true);
  });

  it('writes a curl command that a shell reads as it was typed', () => {
    const page = fixture.nativeElement;
    const method = page.querySelectorAll('select')[1];
    method.value = 'POST';
    method.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const body = page.querySelector('textarea');
    body.value = `{"note": "it's  two spaces"}`;
    body.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(text()).toContain(`--data-raw '{"note": "it'\\''s  two spaces"}'`);
  });
});
