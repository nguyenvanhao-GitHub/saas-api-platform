import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { TeamsComponent } from './teams.component';

const member = (id: string, role: string, status = 'ACTIVE') => ({
  id: `m-${id}`,
  invitedEmail: `${id}@acme.test`,
  role,
  status,
  createdAt: '2026-12-01T00:00:00Z',
  user: status === 'ACTIVE' ? { id, email: `${id}@acme.test`, fullName: id } : null,
});
const team = {
  id: 'o-1',
  name: 'Acme',
  slug: 'acme',
  members: [
    member('ann', 'OWNER'),
    member('bob', 'ADMIN'),
    member('cat', 'VIEWER'),
    member('dan', 'DEVELOPER', 'PENDING'),
  ],
};
const t = (key: string, params: object = {}) => [key, ...Object.values(params)].join(' ');

describe('TeamsComponent', () => {
  let fixture: ComponentFixture<TeamsComponent>;
  let http: HttpTestingController;
  const toast = { success: jest.fn(), failure: jest.fn() };
  const ask = jest.fn();
  const refreshAccessToken = jest.fn(() => of('token'));

  function open(userId: string, role: string): void {
    jest.clearAllMocks();
    ask.mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [TeamsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            can: () => role === 'OWNER' || role === 'ADMIN',
            currentUser: () => ({ userId }),
            organization: () => ({ role }),
            refreshAccessToken,
          },
        },
        { provide: ConfirmService, useValue: { ask } },
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { t, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TeamsComponent);
    fixture.detectChanges();
    load();
  }
  afterEach(() => http.verify());

  function load(): void {
    http.expectOne((r) => r.method === 'GET').flush({ data: team });
    fixture.detectChanges();
  }
  const row = (name: string): HTMLElement =>
    [...fixture.nativeElement.querySelectorAll('tbody tr')].find((tr: HTMLElement) =>
      tr.textContent!.includes(name),
    );
  const labels = (from: HTMLElement) =>
    [...from.querySelectorAll('button')].map((b) => b.textContent!.trim());
  async function click(from: HTMLElement, label: string): Promise<void> {
    [...from.querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!.click();
    await Promise.resolve();
    fixture.detectChanges();
  }

  it('offers each member only what the person looking may do with them', () => {
    open('bob', 'ADMIN');
    expect(labels(row('ann'))).toEqual([]);
    expect(labels(row('bob'))).toEqual([]);
    expect(row('bob').textContent).toContain('teams.you');
    expect(labels(row('cat'))).toEqual(['teams.remove_title']);
    expect(labels(row('dan'))).toEqual(['teams.resend', 'teams.withdraw']);
    expect(labels(fixture.nativeElement)).toContain('teams.leave');
  });

  it('lets a viewer leave, and gets a session for another organization', async () => {
    open('cat', 'VIEWER');
    await click(fixture.nativeElement, 'teams.leave');
    expect(ask).toHaveBeenCalledWith('teams.confirm_leave Acme', 'teams.leave');
    http.expectOne((r) => r.url.endsWith('/teams/leave')).flush({ data: null });
    expect(refreshAccessToken).toHaveBeenCalled();
  });

  it('hands the organization over and refreshes the role of the session', async () => {
    open('ann', 'OWNER');
    // The owner cannot leave: the organization would have nobody.
    expect(labels(fixture.nativeElement)).not.toContain('teams.leave');
    await click(row('bob'), 'teams.make_owner');
    const sent = http.expectOne((r) => r.url.endsWith('/teams/transfer-ownership'));
    expect(sent.request.body).toEqual({ memberId: 'm-bob' });
    sent.flush({ data: null });
    expect(refreshAccessToken).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('teams.owner_changed');
    load();
  });

  it('sends an invitation again with the same role', async () => {
    open('ann', 'OWNER');
    await click(row('dan'), 'teams.resend');
    const sent = http.expectOne((r) => r.url.endsWith('/teams/invite'));
    expect(sent.request.body).toEqual({ email: 'dan@acme.test', role: 'DEVELOPER' });
  });

  it('shows the real role again when a change is refused', async () => {
    open('ann', 'OWNER');
    await fixture.whenStable();
    const menu = row('cat').querySelector('select')!;
    menu.value = 'ADMIN';
    menu.dispatchEvent(new Event('change'));
    http
      .expectOne((r) => r.method === 'PATCH')
      .flush({ detail: 'No' }, { status: 409, statusText: 'Conflict' });
    expect(toast.failure).toHaveBeenCalled();
    expect(menu.value).toBe('VIEWER');
  });
});
