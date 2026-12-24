import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { EMPTY, of, Subject } from 'rxjs';
import { AuthSession } from '../../core/models';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { RealtimeSocketService } from '../../core/services/realtime-socket.service';
import { StatusService } from '../../core/services/status.service';
import { ToastService } from '../../core/services/toast.service';
import { MainLayoutComponent } from './main-layout.component';

@Component({ standalone: true, template: 'page' })
class PageComponent {}

describe('MainLayoutComponent', () => {
  const organization = signal<{ name: string; suspended: boolean } | null>(null);
  const moved$ = new Subject<Partial<AuthSession>>();
  const auth = {
    isAuthenticated: () => true,
    isAdmin: signal(false),
    can: () => false,
    organization,
    currentUser: signal(null),
    moved$,
    refreshAccessToken: jest.fn(() => of('token')),
    logout: jest.fn(),
  };
  const notifications = {
    fetchUnreadCount: jest.fn(() => of(0)),
    unreadCount: signal(0),
    notifications: signal([]),
  };

  const realtime = { connect: jest.fn(), notification$: new Subject<unknown>() };
  const toast = { info: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    organization.set(null);
    TestBed.configureTestingModule({
      imports: [MainLayoutComponent],
      providers: [
        provideRouter([
          { path: 'page', component: PageComponent },
          { path: 'other', component: PageComponent },
          { path: 'switching-organization', children: [] },
        ]),
        { provide: AuthService, useValue: auth },
        { provide: NotificationService, useValue: notifications },
        { provide: RealtimeSocketService, useValue: realtime },
        { provide: StatusService, useValue: { overall: signal('UNKNOWN'), watch: () => EMPTY } },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  function query(fixture: { nativeElement: HTMLElement }, id: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-testid="${id}"]`);
  }

  it('opens from the menu button and closes from the backdrop', () => {
    const fixture = TestBed.createComponent(MainLayoutComponent);
    fixture.detectChanges();
    expect(query(fixture, 'sidebar')?.classList).toContain('-translate-x-full');

    query(fixture, 'menu-button')?.click();
    fixture.detectChanges();
    expect(query(fixture, 'sidebar')?.classList).toContain('translate-x-0');

    query(fixture, 'drawer-backdrop')?.click();
    fixture.detectChanges();
    expect(query(fixture, 'drawer-backdrop')).toBeNull();
    expect(query(fixture, 'sidebar')?.classList).toContain('-translate-x-full');
  });

  it('reduces the menu to icons and remembers it', () => {
    localStorage.removeItem('console.menu.collapsed');
    const open = () => {
      const fixture = TestBed.createComponent(MainLayoutComponent);
      fixture.detectChanges();
      return fixture;
    };
    const names = (fixture: { nativeElement: HTMLElement }) =>
      query(fixture, 'sidebar-nav')?.querySelectorAll('a .sr-only').length;
    const first = open();
    expect(names(first)).toBe(0);
    query(first, 'collapse-button')?.click();
    first.detectChanges();
    expect(names(first)).toBeGreaterThan(0);
    expect(names(open())).toBeGreaterThan(0);
    localStorage.removeItem('console.menu.collapsed');
  });

  it('closes after navigating', async () => {
    const fixture = TestBed.createComponent(MainLayoutComponent);
    fixture.detectChanges();
    fixture.componentInstance.drawerOpen.set(true);
    await TestBed.inject(Router).navigateByUrl('/page');
    expect(fixture.componentInstance.drawerOpen()).toBe(false);
  });

  it('counts again when something new arrives, on whatever page the user is', () => {
    const fixture = TestBed.createComponent(MainLayoutComponent);
    fixture.detectChanges();
    expect(realtime.connect).toHaveBeenCalled();
    const before = notifications.fetchUnreadCount.mock.calls.length;
    realtime.notification$.next({ userId: 'u-1', payload: null });
    expect(notifications.fetchUnreadCount).toHaveBeenCalledTimes(before + 1);
  });

  it('says that the organization is suspended, and asks again when that changes', () => {
    const fixture = TestBed.createComponent(MainLayoutComponent);
    fixture.detectChanges();
    expect(query(fixture, 'suspended')).toBeNull();
    organization.set({ name: 'Acme', suspended: true });
    fixture.detectChanges();
    expect(query(fixture, 'suspended')).not.toBeNull();

    realtime.notification$.next({ userId: 'u-1', payload: { event: 'invoice:issued' } });
    expect(auth.refreshAccessToken).not.toHaveBeenCalled();
    realtime.notification$.next({ userId: 'u-1', payload: { event: 'organization:status' } });
    expect(auth.refreshAccessToken).toHaveBeenCalled();
  });

  it('opens the page again when the session moved to another organization', async () => {
    const fixture = TestBed.createComponent(MainLayoutComponent);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/page');
    const opened = jest.spyOn(router, 'navigateByUrl');
    moved$.next({ email: 'dev@acme.test', organization: { name: 'Bravo' } as never });
    await fixture.whenStable();
    expect(toast.info).toHaveBeenCalled();
    expect(opened.mock.calls.map(([url]) => url)).toEqual(['/switching-organization', '/page']);
  });

  it('starts every page at its top, with the keyboard focus on it', async () => {
    const fixture = TestBed.createComponent(MainLayoutComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const router = TestBed.inject(Router);
    const main = fixture.nativeElement.querySelector('main') as HTMLElement;
    await router.navigateByUrl('/page');
    main.scrollTop = 300;
    // Another list page of the same page: the reader stays where they are.
    await router.navigateByUrl('/page?page=2');
    expect(main.scrollTop).toBe(300);
    await router.navigateByUrl('/other');
    expect(main.scrollTop).toBe(0);
    expect(document.activeElement).toBe(main);
    fixture.nativeElement.remove();
  });
});
