import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { FirewallScope } from '../../../core/services/firewall.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { FirewallComponent } from './firewall.component';

const office = {
  id: 'r-1',
  ruleType: 'ALLOW' as const,
  cidrIp: '203.0.113.7',
  description: null,
  isActive: true,
  blockedHits: 0,
};
const t = (key: string, params: object = {}) => [key, ...Object.values(params)].join(' ');

describe('FirewallComponent', () => {
  let fixture: ComponentFixture<FirewallComponent>;
  let http: HttpTestingController;
  const ask = jest.fn();

  beforeEach(() => {
    ask.mockReset().mockResolvedValue(false);
    TestBed.configureTestingModule({
      imports: [FirewallComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { can: () => true } },
        { provide: ConfirmService, useValue: { ask } },
        { provide: ToastService, useValue: { success: jest.fn(), failure: jest.fn() } },
        { provide: TranslationService, useValue: { t, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function open(scope: FirewallScope, ...rules: object[]): FirewallComponent {
    fixture = TestBed.createComponent(FirewallComponent);
    fixture.componentRef.setInput('scope', scope);
    fixture.detectChanges();
    http.expectOne((r) => r.method === 'GET').flush({ data: rules });
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('asks before the first "allow only" rule shuts everybody else out', async () => {
    const page = open('org', { ...office, ruleType: 'DENY' }, { ...office, isActive: false });
    page.newRuleType = 'ALLOW';
    page.newCidr = ' 198.51.100.7 ';
    await page.createRule();
    expect(ask).toHaveBeenCalledWith(
      'firewall.confirm_first_allow_org 198.51.100.7',
      'firewall.restrict',
    );
    http.expectNone((r) => r.method === 'POST');

    ask.mockResolvedValue(true);
    await page.createRule();
    const sent = http.expectOne((r) => r.method === 'POST');
    expect(sent.request.body).toMatchObject({ ruleType: 'ALLOW', cidrIp: '198.51.100.7' });
  });

  it('asks the same when a paused one is switched on for every customer', async () => {
    const paused = { ...office, isActive: false };
    const page = open('platform', paused);
    await page.toggleRule(paused as never);
    expect(ask.mock.calls[0][0]).toBe('firewall.confirm_first_allow_platform 203.0.113.7');
    http.expectNone((r) => r.method === 'PATCH');
  });

  it('adds one more address, or a block, without a question', async () => {
    const page = open('org', office);
    page.newRuleType = 'ALLOW';
    page.newCidr = '198.51.100.7';
    await page.createRule();
    http.expectOne((r) => r.method === 'POST').flush({}, { status: 500, statusText: 'Error' });
    page.newRuleType = 'DENY';
    await page.createRule();
    http.expectOne((r) => r.method === 'POST');
    expect(ask).not.toHaveBeenCalled();
  });
});
