import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { StatusService } from '../../core/services/status.service';
import { MainLayoutComponent } from './main-layout.component';

@Component({ standalone: true, template: 'page' })
class PageComponent {}

describe('MainLayoutComponent (phone drawer)', () => {
  const auth = {
    isAuthenticated: () => true,
    isAdmin: signal(false),
    can: () => false,
    organization: signal(null),
    currentUser: signal(null),
    logout: jest.fn(),
  };
  const notifications = {
    fetchUnreadCount: () => of(0),
    unreadCount: signal(0),
    notifications: signal([]),
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [MainLayoutComponent],
      providers: [
        provideRouter([{ path: 'page', component: PageComponent }]),
        { provide: AuthService, useValue: auth },
        { provide: NotificationService, useValue: notifications },
        {
          provide: StatusService,
          useValue: { getPublicStatus: () => of({ data: { overallStatus: 'UNKNOWN' } }) },
        },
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

  it('closes after navigating', async () => {
    const fixture = TestBed.createComponent(MainLayoutComponent);
    fixture.detectChanges();
    fixture.componentInstance.drawerOpen.set(true);
    await TestBed.inject(Router).navigateByUrl('/page');
    expect(fixture.componentInstance.drawerOpen()).toBe(false);
  });
});
