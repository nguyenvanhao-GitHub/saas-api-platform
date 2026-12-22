import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { NotificationService } from '../../core/services/notification.service';
import { RealtimeSocketService } from '../../core/services/realtime-socket.service';
import { ToastService } from '../../core/services/toast.service';
import { TranslationService } from '../../core/services/translation.service';
import { NotificationBellComponent } from './notification-bell.component';

const note = { id: 'n-1', title: 'Reply', content: 'Fixed', isRead: false, createdAt: 0 };

describe('NotificationBellComponent', () => {
  const notification$ = new Subject<unknown>();
  const toast = { error: jest.fn() };

  function open() {
    TestBed.configureTestingModule({
      imports: [NotificationBellComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RealtimeSocketService, useValue: { notification$ } },
        { provide: ToastService, useValue: toast },
        { provide: TranslationService, useValue: { t: (k: string) => k } },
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
