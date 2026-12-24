import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmService } from '../../../core/services/confirm.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { AdminUsersComponent } from './users.component';

const user = {
  id: 'u-1',
  email: 'dev@test.local',
  fullName: 'Dev',
  role: 'USER',
  status: 'ACTIVE',
  createdAt: '2026-12-01T00:00:00Z',
};
const admin = { ...user, id: 'a-1', email: 'admin@test.local', role: 'ADMIN' };

describe('AdminUsersComponent', () => {
  let fixture: ComponentFixture<AdminUsersComponent>;
  let http: HttpTestingController;
  const ask = jest.fn();
  const toast = { success: jest.fn(), failure: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    ask.mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [AdminUsersComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        { provide: ConfirmService, useValue: { ask } },
        { provide: TranslationService, useValue: { t: (k: string) => k, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminUsersComponent);
    fixture.detectChanges();
  });
  afterEach(() => http.verify());

  function list(content: object[]) {
    const sent = http.expectOne((r) => r.method === 'GET' && r.url.endsWith('/users'));
    sent.flush({ data: { content, totalElements: content.length, totalPages: 1 } });
    fixture.detectChanges();
    return sent.request.params;
  }
  /** Clicks the button of the first row and lets the answer to the question arrive. */
  async function lock(): Promise<void> {
    rows()[0].querySelector('button')!.click();
    await Promise.resolve();
  }
  const rows = (): HTMLElement[] => [...fixture.nativeElement.querySelectorAll('tbody tr')];

  it('locks an account after asking, and offers to unlock it', async () => {
    list([user, admin]);
    // Administrators cannot be locked, so there is no button that would only fail.
    expect(rows()[1].querySelector('button')).toBeNull();

    await lock();
    expect(ask).toHaveBeenCalledWith('admin.confirm_lock', 'admin.lock', true);
    const sent = http.expectOne((r) => r.url.endsWith('/users/u-1/status'));
    expect(sent.request.body).toEqual({ status: 'LOCKED' });
    sent.flush({ message: 'Account locked', data: { ...user, status: 'LOCKED' } });
    fixture.detectChanges();
    expect(toast.success).toHaveBeenCalledWith('Account locked');
    expect(rows()[0].textContent).toContain('account_status.LOCKED');
    expect(rows()[0].querySelector('button')!.textContent).toContain('admin.unlock');
  });

  it('does nothing when the administrator changes their mind', async () => {
    list([user]);
    ask.mockResolvedValue(false);
    await lock();
    http.expectNone((r) => r.method === 'PATCH');
  });

  it('keeps the status and shows the reason when the change is refused', async () => {
    list([user]);
    await lock();
    http
      .expectOne((r) => r.method === 'PATCH')
      .flush({ detail: 'Not allowed' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(toast.failure).toHaveBeenCalledWith(
      expect.objectContaining({ status: 403 }),
      'admin.status_failed',
    );
    expect(rows()[0].textContent).toContain('account_status.ACTIVE');
    expect(rows()[0].querySelector('button')!.disabled).toBe(false);
  });

  it('searches from the first page and keeps the search while paging', () => {
    list([user]);
    const page = fixture.componentInstance;
    page.page.set(3);
    page.query = ' acme ';
    page.search();
    const found = list([]);
    expect([found.get('page'), found.get('search')]).toEqual(['0', 'acme']);
    expect(rows()[0].textContent).toContain('admin.no_users');
    page.onPageChange(1);
    expect(list([user]).get('search')).toBe('acme');
  });
});
