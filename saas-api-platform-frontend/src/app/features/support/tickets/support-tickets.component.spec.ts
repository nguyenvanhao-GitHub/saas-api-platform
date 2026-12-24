import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { RealtimeSocketService } from '../../../core/services/realtime-socket.service';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { SupportTicketsComponent } from './support-tickets.component';

const ticket = {
  id: 't-1',
  code: 'TCK-1',
  title: 'Slow',
  description: 'Slow since noon',
  category: 'API_GATEWAY',
  priority: 'HIGH',
  status: 'OPEN',
  nextStatuses: ['IN_PROGRESS', 'RESOLVED'],
  assigneeEmail: null as string | null,
  requesterEmail: 'dev@acme.test',
  organizationName: 'Acme',
  createdAt: '2026-12-22T09:00:00Z',
  slaBreached: false,
  slaResolutionDueAt: '2026-12-22T10:00:00Z',
  comments: [
    {
      id: 'c-1',
      fromStaff: true,
      authorEmail: 'staff@acme.test' as string | null,
      body: 'Looking into it',
      isInternal: false,
      createdAt: '2026-12-22T09:10:00Z',
    },
    {
      id: 'c-2',
      fromStaff: true,
      authorEmail: 'staff@acme.test',
      body: 'Bad node 7',
      isInternal: true,
      createdAt: '2026-12-22T09:20:00Z',
    },
  ],
};

const t = (key: string, params: object = {}) => [key, ...Object.values(params)].join(' ');

describe('SupportTicketsComponent', () => {
  let fixture: ComponentFixture<SupportTicketsComponent>;
  let http: HttpTestingController;
  const permissions = new Set<string>();
  const toast = { success: jest.fn(), failure: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    permissions.clear();
    TestBed.configureTestingModule({
      imports: [SupportTicketsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            can: (p: string) => permissions.has(p),
            currentUser: () => ({ email: 'me@platform.test' }),
          },
        },
        { provide: ToastService, useValue: toast },
        {
          provide: RealtimeSocketService,
          useValue: { connect: jest.fn(), notification$: new Subject() },
        },
        { provide: TranslationService, useValue: { t, currentLang: () => 'en' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(SupportTicketsComponent);
  });

  afterEach(() => http.verify());

  const listRequest = (): TestRequest =>
    http.expectOne((r) => r.method === 'GET' && r.url.endsWith('/support-tickets'));

  function answer(request: TestRequest, content: object[], totalElements = content.length): void {
    const totalPages = Math.max(1, Math.ceil(totalElements / 10));
    request.flush({ data: { content, totalElements, totalPages, summary: { OPEN: 1 } } });
    fixture.detectChanges();
  }

  const find = (selector: string) => fixture.nativeElement.querySelector(selector);
  const statusMenu = () => find('article select');

  it('shows a customer the status, without the menu that only staff may use', () => {
    permissions.add('ticket:create').add('ticket:comment');
    fixture.detectChanges();
    answer(listRequest(), [ticket]);
    expect(find('[data-testid=ticket-status]').textContent.trim()).toBe('support.status_open');
    expect(statusMenu()).toBeNull();
    expect(find('input[type=checkbox]')).toBeNull();
    expect(find('form')).not.toBeNull();
  });

  it('offers a viewer neither a new ticket nor a reply', () => {
    fixture.detectChanges();
    answer(listRequest(), [ticket]);
    expect(find('form')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('support.send');
  });

  it('lets staff tell internal notes apart and write them', async () => {
    permissions.add('ticket:transition').add('ticket:comment');
    fixture.detectChanges();
    answer(listRequest(), [ticket]);
    expect(statusMenu()).not.toBeNull();
    const notes = [...fixture.nativeElement.querySelectorAll('[data-testid="internal-note"]')];
    expect(notes.map((n: HTMLElement) => n.textContent)).toEqual([
      expect.stringContaining('Bad node 7'),
    ]);

    await fixture.whenStable();
    find('input[type=checkbox]').click();
    fixture.componentInstance.commentDrafts['t-1'] = 'Escalated';
    fixture.componentInstance.postComment('t-1');
    const sent = http.expectOne((r) => r.url.endsWith('/t-1/comments'));
    expect(sent.request.body).toEqual({ body: 'Escalated', isInternal: true });
    sent.flush({ data: {} });
    answer(listRequest(), [ticket]);

    // The next reply goes to the customer unless the box is ticked again.
    fixture.componentInstance.commentDrafts['t-1'] = 'Fixed';
    fixture.componentInstance.postComment('t-1');
    const reply = http.expectOne((r) => r.url.endsWith('/t-1/comments'));
    expect(reply.request.body).toEqual({ body: 'Fixed', isInternal: false });
    reply.flush({ message: 'Too long' }, { status: 400, statusText: 'Bad Request' });
    expect(toast.failure).toHaveBeenCalledWith(
      expect.objectContaining({ status: 400 }),
      'support.reply_failed',
    );
    expect(fixture.componentInstance.commentDrafts['t-1']).toBe('Fixed');
  });

  it('offers staff only the moves that are allowed, and goes back when one is refused', async () => {
    permissions.add('ticket:transition');
    fixture.detectChanges();
    answer(listRequest(), [ticket]);
    await fixture.whenStable();
    const menu = statusMenu() as HTMLSelectElement;
    expect([...menu.options].map((option) => option.value)).toEqual([
      'OPEN',
      'IN_PROGRESS',
      'RESOLVED',
    ]);
    expect(fixture.nativeElement.textContent).toContain('Acme');

    menu.value = 'RESOLVED';
    menu.dispatchEvent(new Event('change'));
    const move = http.expectOne((r) => r.url.endsWith('/t-1/transition'));
    expect(move.request.body.status).toBe('RESOLVED');
    move.flush({}, { status: 422, statusText: 'Unprocessable' });
    fixture.detectChanges();
    expect(menu.value).toBe('OPEN');
    expect(toast.failure).toHaveBeenCalled();
    answer(listRequest(), [ticket]);
  });

  it('lets a member of staff take a ticket over without moving it', () => {
    permissions.add('ticket:transition');
    fixture.detectChanges();
    answer(listRequest(), [{ ...ticket, assigneeEmail: 'other@platform.test' }]);
    expect(fixture.nativeElement.textContent).toContain('support.assignee other@platform.test');
    find('article button').click();
    const move = http.expectOne((r) => r.url.endsWith('/t-1/transition'));
    expect(move.request.body).toEqual({ status: 'OPEN', assigneeEmail: 'me@platform.test' });
    move.flush({ data: {} });
    answer(listRequest(), [{ ...ticket, assigneeEmail: 'me@platform.test' }]);
    expect(find('article button')).toBeNull();
  });

  it('names the support team, not the person, to a customer', () => {
    permissions.add('ticket:comment');
    fixture.detectChanges();
    const [comment] = ticket.comments;
    const comments = [{ ...comment, authorEmail: null }];
    answer(listRequest(), [{ ...ticket, status: 'RESOLVED', nextStatuses: [], comments }]);
    expect(find('article li').textContent).toContain('support.team');
    expect(find('article form').textContent).toContain('support.reopens');
  });

  it('shows a new ticket also when the list was filtered', () => {
    permissions.add('ticket:create');
    fixture.detectChanges();
    answer(listRequest(), []);
    const page = fixture.componentInstance;
    page['statusFilter'] = 'CLOSED';
    Object.assign(page.form, { title: 'Slow', description: 'Since noon' });
    page.createTicket();
    const sent = http.expectOne((r) => r.method === 'POST');
    expect(sent.request.body.priority).toBe('MEDIUM');
    sent.flush({ data: {} });
    const list = listRequest();
    expect(list.request.params.has('status')).toBe(false);
    answer(list, [ticket]);
    expect(page.form.title).toBe('');
  });

  it('reaches the tickets after the first ten, and steps back from an emptied page', () => {
    fixture.detectChanges();
    const first = listRequest();
    expect(first.request.params.toString()).toBe('page=0&size=10');
    answer(first, [ticket], 11);

    fixture.componentInstance.goTo(1);
    const second = listRequest();
    expect(second.request.params.toString()).toBe('page=1&size=10');
    answer(second, [], 10);
    const back = listRequest();
    expect(back.request.params.get('page')).toBe('0');
    answer(back, [ticket], 10);
    expect(fixture.componentInstance.page()).toBe(0);
  });
});
