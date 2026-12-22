import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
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
  let ask: jest.SpyInstance;
  const toast = { success: jest.fn(), error: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    ask = jest.spyOn(window, 'confirm').mockReturnValue(true);
    TestBed.configureTestingModule({
      imports: [AdminUsersComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { t: (k: string) => k, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminUsersComponent);
    fixture.detectChanges();
  });
  afterEach(() => {
    http.verify();
    ask.mockRestore();
  });

  function list(content: object[]) {
    const sent = http.expectOne((r) => r.method === 'GET' && r.url.endsWith('/users'));
    sent.flush({ data: { content, totalElements: content.length, totalPages: 1 } });
    fixture.detectChanges();
    return sent.request.params;
  }
  const rows = (): HTMLElement[] => [...fixture.nativeElement.querySelectorAll('tbody tr')];

  it('locks an account after asking, and offers to unlock it', () => {
    list([user, admin]);
    // Administrators cannot be locked, so there is no button that would only fail.
    expect(rows()[1].querySelector('button')).toBeNull();

    rows()[0].querySelector('button')!.click();
    expect(ask).toHaveBeenCalledWith('admin.confirm_lock');
    const sent = http.expectOne((r) => r.url.endsWith('/users/u-1/status'));
    expect(sent.request.body).toEqual({ status: 'LOCKED' });
    sent.flush({ message: 'Account locked', data: { ...user, status: 'LOCKED' } });
    fixture.detectChanges();
    expect(toast.success).toHaveBeenCalledWith('Account locked');
    expect(rows()[0].textContent).toContain('account_status.LOCKED');
    expect(rows()[0].querySelector('button')!.textContent).toContain('admin.unlock');
  });

  it('does nothing when the administrator changes their mind', () => {
    list([user]);
    ask.mockReturnValue(false);
    rows()[0].querySelector('button')!.click();
    http.expectNone((r) => r.method === 'PATCH');
  });

  it('keeps the status and shows the reason when the change is refused', () => {
    list([user]);
    rows()[0].querySelector('button')!.click();
    http
      .expectOne((r) => r.method === 'PATCH')
      .flush({ detail: 'Not allowed' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(toast.error).toHaveBeenCalledWith('Not allowed');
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
