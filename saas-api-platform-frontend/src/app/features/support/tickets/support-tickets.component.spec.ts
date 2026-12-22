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
  slaBreached: false,
  slaResolutionDueAt: '2026-12-22T10:00:00Z',
  comments: [
    { id: 'c-1', authorEmail: 'staff@acme.test', body: 'Looking into it', isInternal: false },
    { id: 'c-2', authorEmail: 'staff@acme.test', body: 'Bad node 7', isInternal: true },
  ],
};

describe('SupportTicketsComponent', () => {
  let fixture: ComponentFixture<SupportTicketsComponent>;
  let http: HttpTestingController;
  const permissions = new Set<string>();
  const toast = { success: jest.fn(), error: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    permissions.clear();
    TestBed.configureTestingModule({
      imports: [SupportTicketsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { can: (p: string) => permissions.has(p) } },
        { provide: ToastService, useValue: toast },
        {
          provide: RealtimeSocketService,
          useValue: { connect: jest.fn(), notification$: new Subject() },
        },
        { provide: TranslationService, useValue: { t: (k: string) => k, currentLang: () => 'en' } },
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
  const statusMenu = () => find('.space-y-3 select.px-3');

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

  it('lets staff tell internal notes apart and write them', () => {
    permissions.add('ticket:transition').add('ticket:comment');
    fixture.detectChanges();
    answer(listRequest(), [ticket]);
    expect(statusMenu()).not.toBeNull();
    const notes = [...fixture.nativeElement.querySelectorAll('.bg-amber-500\\/10')];
    expect(notes.map((n: HTMLElement) => n.textContent)).toEqual([
      expect.stringContaining('Bad node 7'),
    ]);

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
    expect(toast.error).toHaveBeenCalledWith('Too long');
    expect(fixture.componentInstance.commentDrafts['t-1']).toBe('Fixed');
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
