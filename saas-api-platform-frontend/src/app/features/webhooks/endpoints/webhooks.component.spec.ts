import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { WebhooksComponent } from './webhooks.component';

const hook = {
  id: 'w-1',
  targetUrl: 'https://acme.test/hook',
  events: 'invoice.paid,usage.alert',
  status: 'ACTIVE',
  secretPreview: 'whsec_…1234',
  failedEvents: 0,
  createdAt: '2026-12-01T00:00:00Z',
};
const t = (key: string, params: object = {}) => [key, ...Object.values(params)].join(' ');

describe('WebhooksComponent', () => {
  let fixture: ComponentFixture<WebhooksComponent>;
  let http: HttpTestingController;
  const toast = { success: jest.fn(), error: jest.fn(), failure: jest.fn() };
  const ask = jest.fn();

  function open(...hooks: object[]): void {
    jest.clearAllMocks();
    ask.mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [WebhooksComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { can: () => true } },
        { provide: ConfirmService, useValue: { ask } },
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { t, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(WebhooksComponent);
    fixture.detectChanges();
    list(...hooks);
  }
  afterEach(() => http.verify());

  function list(...hooks: object[]): void {
    http.expectOne((r) => r.url.endsWith('/webhooks/me')).flush({ data: hooks });
    fixture.detectChanges();
  }
  const page = () => fixture.nativeElement as HTMLElement;
  const box = (name: string) => page().querySelector<HTMLInputElement>(`[name="${name}"]`)!;
  function click(label: string): void {
    const found = [...page().querySelectorAll('button')].filter((b) =>
      b.textContent!.includes(label),
    );
    found.at(-1)!.click();
    fixture.detectChanges();
  }

  it('registers an endpoint for the events that were ticked, and shows its secret once', async () => {
    open();
    click('wh.register_btn');
    await fixture.whenStable();
    box('targetUrl').value = ' https://acme.test/new ';
    box('targetUrl').dispatchEvent(new Event('input'));
    // Ticked at first: a paid invoice and a new plan.
    box('subscription.created').click();
    box('usage.alert').click();
    click('btn.save');
    const sent = http.expectOne((r) => r.method === 'POST');
    expect(sent.request.body).toEqual({
      targetUrl: 'https://acme.test/new',
      events: 'invoice.paid,usage.alert',
    });
    sent.flush({ data: { ...hook, secret: 'whsec_all' } });
    list(hook);
    expect(page().textContent).toContain('whsec_all');
  });

  it('does not save an endpoint that would get nothing', () => {
    open(hook);
    click('common.edit');
    box('invoice.paid').click();
    box('usage.alert').click();
    click('btn.save');
    expect(page().textContent).toContain('wh.events_required');
    box('every').click();
    click('btn.save');
    const sent = http.expectOne((r) => r.method === 'PATCH');
    expect(sent.request.body).toEqual({ targetUrl: hook.targetUrl, events: '*' });
    sent.flush({ data: {} });
    list({ ...hook, events: '*' });
    expect(page().querySelector('app-dialog')).toBeNull();
    expect(page().textContent).toContain('wh.every_event');
  });

  it('pauses an endpoint and enables it again', () => {
    open(hook);
    click('common.pause');
    const pause = http.expectOne((r) => r.url.endsWith('/webhooks/w-1'));
    expect(pause.request.body).toEqual({ isActive: false });
    pause.flush({ data: {} });
    list({ ...hook, status: 'PAUSED' });
    expect(page().textContent).toContain('webhook_status.PAUSED');
    click('common.enable');
    const resume = http.expectOne((r) => r.url.endsWith('/webhooks/w-1'));
    expect(resume.request.body).toEqual({ isActive: true });
    resume.flush({}, { status: 409, statusText: 'Conflict' });
    expect(toast.failure).toHaveBeenCalled();
  });

  it.each([
    [{ success: true, responseStatus: 200 }, 'success', 'wh.ping_sent'],
    [{ success: false, responseStatus: 500 }, 'error', 'wh.ping_refused 500'],
    [{ success: false, responseStatus: null }, 'error', 'wh.ping_unreachable'],
  ] as const)('says what a test call came to: %j', (data, kind, message) => {
    open(hook);
    click('wh.ping_btn');
    http.expectOne((r) => r.url.endsWith('/w-1/test')).flush({ data });
    expect(toast[kind]).toHaveBeenCalledWith(message);
    expect(toast.success).toHaveBeenCalledTimes(kind === 'success' ? 1 : 0);
  });

  it('names the endpoint before it deletes one', async () => {
    open(hook);
    ask.mockResolvedValue(false);
    click('btn.delete');
    await Promise.resolve();
    expect(ask).toHaveBeenCalledWith(`wh.confirm_delete ${hook.targetUrl}`, 'btn.delete');
  });

  it('lists what was never delivered and sends it again', () => {
    open({ ...hook, failedEvents: 2 });
    const failed = () => http.expectOne((r) => r.url.endsWith('/w-1/failed'));
    const event = { id: 'e-1', eventType: 'invoice.paid', attempts: 8, createdAt: hook.createdAt };
    click('wh.failed_count 2');
    failed().flush({ data: [event, { ...event, id: 'e-2' }] });
    fixture.detectChanges();

    click('wh.replay_all');
    http.expectOne((r) => r.url.endsWith('/w-1/replay')).flush({ data: { count: 2 } });
    list(hook);
    failed().flush({ data: [event] });
    fixture.detectChanges();
    expect(page().textContent).not.toContain('wh.replay_all');

    click('wh.replay');
    http
      .expectOne((r) => r.url.endsWith('/w-1/replay/e-1'))
      .flush({ detail: 'Paused' }, { status: 409, statusText: 'Conflict' });
    expect(toast.failure).toHaveBeenCalledWith(
      expect.objectContaining({ status: 409 }),
      'wh.replay_failed',
    );
  });

  it('shows the attempts, also those that got no answer', () => {
    open(hook);
    click('wh.inspect_logs');
    const attempt = {
      id: 'l-1',
      eventType: 'usage.alert',
      payload: '{}',
      responseStatus: null,
      responseBody: null,
      success: false,
      latencyMs: 5000,
      retryCount: 1,
      createdAt: hook.createdAt,
    };
    http.expectOne((r) => r.url.endsWith('/w-1/logs')).flush({ data: [attempt] });
    fixture.detectChanges();
    expect(page().textContent).toContain('wh.no_answer');
    expect(page().textContent).toContain('5,000 ms');
  });
});
