import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { GatewayStatus, StatusService } from '../../core/services/status.service';
import { UserMenuComponent } from './user-menu.component';

describe('UserMenuComponent', () => {
  const currentUser = signal({ fullName: 'Vy Anh Viewer', email: 'viewer@example.com' });

  const overall = signal<GatewayStatus>('UNKNOWN');

  function open() {
    TestBed.configureTestingModule({
      imports: [UserMenuComponent],
      providers: [
        provideRouter([]),
        { provide: StatusService, useValue: { overall } },
        {
          provide: AuthService,
          useValue: {
            currentUser,
            isAdmin: signal(false),
            organization: signal({ name: 'Acme', role: 'VIEWER' }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(UserMenuComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const trigger = host.querySelector('[data-testid="user-menu"]') as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();
    return { fixture, host, trigger };
  }

  afterEach(() => document.body.replaceChildren());

  it('shows who is signed in, the account page and logout', () => {
    const { fixture, host, trigger } = open();
    expect(trigger.textContent).toContain('VV');
    expect(host.textContent).toContain('viewer@example.com');
    expect(host.querySelector('a')?.getAttribute('href')).toBe('/profile');
    const left = jest.fn();
    fixture.componentInstance.logout.subscribe(left);
    (host.querySelector('button:not([data-testid])') as HTMLButtonElement).click();
    expect(left).toHaveBeenCalled();
  });

  it('leads to the status page and the documentation, each in a new tab', () => {
    const { host } = open();
    const outside = [...host.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]')];
    expect(outside.map((link) => link.getAttribute('href'))).toEqual([
      '/status',
      expect.stringMatching(/\/(vi|en|ja|ko|zh)\/docs$/),
      expect.stringMatching(/\/docs$/),
    ]);
  });

  it('shows an outage on the dot of the status page', () => {
    const { fixture, host } = open();
    const dot = () => {
      fixture.detectChanges();
      return host.querySelector('[data-testid="status-dot"]')!.className;
    };
    overall.set('ALL_SYSTEMS_OPERATIONAL');
    expect(dot()).toContain('bg-emerald-500');
    overall.set('MAJOR_OUTAGE');
    expect(dot()).toContain('bg-rose-500');
  });

  it('closes on a click outside, and on Escape with the focus back on its button', () => {
    const { fixture, host, trigger } = open();
    document.body.click();
    fixture.detectChanges();
    expect(host.querySelector('a')).toBeNull();

    trigger.click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(host.querySelector('a')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
