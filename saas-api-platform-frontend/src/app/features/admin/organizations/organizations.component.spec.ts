import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AdminOrganizationsComponent } from './organizations.component';

const acme = {
  id: 'o-1',
  name: 'Acme',
  slug: 'acme',
  ownerEmail: 'owner@acme.test',
  members: 3,
  createdAt: '2026-12-01T00:00:00Z',
  suspendedAt: null,
  suspendedReason: null,
};
const stopped = { ...acme, suspendedAt: '2026-12-20T00:00:00Z', suspendedReason: 'Unpaid' };
const t = (key: string, params: object = {}) => [key, ...Object.values(params)].join(' ');

describe('AdminOrganizationsComponent', () => {
  let fixture: ComponentFixture<AdminOrganizationsComponent>;
  let http: HttpTestingController;
  const toast = { success: jest.fn(), failure: jest.fn() };
  const ask = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [AdminOrganizationsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ConfirmService, useValue: { ask } },
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { t, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminOrganizationsComponent);
    fixture.detectChanges();
  });
  afterEach(() => http.verify());

  /** Answers the request for the list and returns what it asked for. */
  function list(...content: object[]): string {
    const sent = http.expectOne((r) => r.method === 'GET');
    sent.flush({ data: { content, totalElements: content.length, totalPages: 1 } });
    fixture.detectChanges();
    return sent.request.params.toString();
  }

  async function click(label: string): Promise<void> {
    const buttons: HTMLButtonElement[] = [...fixture.nativeElement.querySelectorAll('button')];
    buttons.find((b) => b.textContent!.trim() === label)!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function type(name: string, value: string): void {
    const field = fixture.nativeElement.querySelector(`[name=${name}]`);
    field.value = value;
    field.dispatchEvent(new Event('input'));
  }

  it('stops an organization only with a reason its owner can read', async () => {
    list(acme);
    await click('orgs.suspend');
    const submit = () => fixture.nativeElement.querySelector('[role=dialog] [type=submit]').click();
    submit();
    http.expectNone((r) => r.method === 'PATCH');

    type('reason', ' Unpaid since May ');
    submit();
    const sent = http.expectOne((r) => r.url.endsWith('/admin/organizations/o-1/status'));
    expect(sent.request.body).toEqual({ suspended: true, reason: 'Unpaid since May' });
    sent.flush({ message: 'Suspended' });
    expect(toast.success).toHaveBeenCalledWith('Suspended');
    list(stopped);
    const row = fixture.nativeElement.querySelector('tbody').textContent;
    expect(row).toContain('orgs.suspended');
    expect(row).toContain('Unpaid');
  });

  it('asks before the traffic starts again', async () => {
    list(stopped);
    ask.mockResolvedValueOnce(false);
    await click('orgs.resume');
    http.expectNone((r) => r.method === 'PATCH');

    ask.mockResolvedValueOnce(true);
    await click('orgs.resume');
    expect(ask).toHaveBeenLastCalledWith('orgs.confirm_resume Acme', 'orgs.resume', false);
    const sent = http.expectOne((r) => r.method === 'PATCH');
    expect(sent.request.body).toEqual({ suspended: false });
    sent.flush({ detail: 'Try later' }, { status: 503, statusText: 'Unavailable' });
    expect(toast.failure).toHaveBeenCalled();
  });

  it('searches, and narrows the list to the suspended ones', async () => {
    expect(list(acme)).toBe('page=0&size=10');
    type('search', ' acme ');
    await click('admin.search_btn');
    expect(list(acme)).toBe('page=0&size=10&search=acme');
    fixture.nativeElement.querySelector('[name=suspended]').click();
    expect(list()).toBe('page=0&size=10&search=acme&suspended=true');
    expect(fixture.nativeElement.textContent).toContain('orgs.empty');
  });
});
