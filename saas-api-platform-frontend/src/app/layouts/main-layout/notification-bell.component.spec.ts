import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { NotificationService } from '../../core/services/notification.service';
import { RealtimeSocketService } from '../../core/services/realtime-socket.service';
import { ToastService } from '../../core/services/toast.service';
import { TranslationService } from '../../core/services/translation.service';
import { NotificationBellComponent } from './notification-bell.component';

const note = {
  id: 'n-1',
  title: 'Reply',
  content: 'Fixed',
  page: '/support-tickets',
  isRead: false,
  createdAt: '2026-12-22T09:00:00Z',
};

describe('NotificationBellComponent', () => {
  const notification$ = new Subject<unknown>();
  const toast = { error: jest.fn() };

  function open() {
    TestBed.configureTestingModule({
      imports: [NotificationBellComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: RealtimeSocketService, useValue: { notification$ } },
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { t: (k: string) => k, currentLang: () => 'en' } },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(NotificationBellComponent);
    const list = () => http.expectOne((r) => r.url.includes('/notifications/me'));
    const text = () => {
      fixture.detectChanges();
      return fixture.nativeElement.textContent as string;
    };
    fixture.detectChanges();
    // Closed, so there is nothing to refresh.
    notification$.next({});
    http.expectNone(() => true);
    fixture.nativeElement.querySelector('button').click();
    return { fixture, http, list, text };
  }

  it('adds what arrives while the list is open', () => {
    const { list, text } = open();
    list().flush({ data: { content: [] } });
    expect(text()).toContain('notif.empty');
    notification$.next({});
    list().flush({ data: { content: [note] } });
    expect(text()).toContain('Reply');
  });

  it('does not call a list that could not be loaded empty', () => {
    const { list, text } = open();
    list().flush({}, { status: 500, statusText: 'Error' });
    expect(text()).toContain('common.load_failed');
    expect(text()).not.toContain('notif.empty');
  });

  it('opens the page a notification is about', () => {
    const { fixture, http, list, text } = open();
    const go = jest.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    list().flush({ data: { content: [note], totalElements: 1 } });
    text();
    fixture.nativeElement.querySelector('app-load-state button').click();
    http.expectOne((r) => r.url.endsWith('/n-1/read')).flush({ data: {} });
    expect(go).toHaveBeenCalledWith('/support-tickets');
    expect(text()).not.toContain('Reply');
  });

  it('shows older ones on request', () => {
    const { fixture, list, text } = open();
    list().flush({ data: { content: [note], totalElements: 30 } });
    expect(text()).toContain('notif.older');
    fixture.nativeElement.querySelector('app-load-state button:last-of-type').click();
    const more = list();
    expect(more.request.params.get('size')).toBe('40');
    more.flush({ data: { content: [note], totalElements: 1 } });
    expect(text()).not.toContain('notif.older');
  });

  it('says so when a notification could not be marked as read', () => {
    const { fixture, http, list, text } = open();
    TestBed.inject(NotificationService).unreadCount.set(1);
    list().flush({ data: { content: [note] } });
    text();
    fixture.nativeElement.querySelector('app-load-state button').click();
    http
      .expectOne((r) => r.url.endsWith('/n-1/read'))
      .flush({}, { status: 500, statusText: 'Error' });
    expect(toast.error).toHaveBeenCalledWith('common.action_failed');
    expect(TestBed.inject(NotificationService).unreadCount()).toBe(1);
  });
});
