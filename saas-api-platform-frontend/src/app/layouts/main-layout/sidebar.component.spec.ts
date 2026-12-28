import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import en from '../../core/i18n/en.json';
import vi from '../../core/i18n/vi.json';
import { AuthService } from '../../core/services/auth.service';
import { NAV_FOOTER, NAV_SECTIONS } from './nav-items';
import { SidebarComponent } from './sidebar.component';

describe('SidebarComponent', () => {
  const admin = signal(false);
  const permissions = signal(new Set<string>());
  const auth = {
    isAdmin: admin,
    can: (permission: string) => permissions().has(permission),
    organization: signal({ id: 'org-1', name: 'Acme', role: 'VIEWER' }),
    currentUser: signal({ fullName: 'Vy Viewer', email: 'viewer@example.com' }),
  };

  function links(): string[] {
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    const nav = fixture.nativeElement.querySelector('[data-testid="sidebar-nav"]') as HTMLElement;
    return [...nav.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '');
  }

  beforeEach(() => {
    localStorage.clear();
    admin.set(false);
    permissions.set(new Set());
    TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
  });

  it('has a Vietnamese and an English label for every menu entry', () => {
    const labels = NAV_SECTIONS.flatMap((s) => [
      ...(s.title ? [s.title] : []),
      ...s.items.map((i) => i.label),
    ]).concat(NAV_FOOTER.label);
    const dictionaries: Record<string, string>[] = [vi, en];
    for (const dictionary of dictionaries) {
      expect(labels.filter((label) => !(label in dictionary))).toEqual([]);
    }
  });

  it('hides gateway pages and the admin section from a member without those permissions', () => {
    const shown = links();
    expect(shown).toContain('/dashboard');
    expect(shown).not.toContain('/api-keys');
    expect(shown).not.toContain('/admin/users');
  });

  it('shows the links a member may open and the admin section to platform admins', () => {
    permissions.set(new Set(['apikey:read', 'usage:read']));
    admin.set(true);
    const shown = links();
    expect(shown).toEqual(expect.arrayContaining(['/api-keys', '/tracing', '/admin/users']));
    expect(shown).not.toContain('/apis');
  });

  it('has its own icon for every entry, so that the collapsed menu can be read', () => {
    const icons = [...NAV_SECTIONS.flatMap((s) => s.items), NAV_FOOTER].map((i) => i.icon);
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('shows only icons when collapsed, with the name of each on hover and for screen readers', () => {
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.componentRef.setInput('collapsed', true);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('a[href="/invoices"]') as HTMLElement;
    expect(link.title).not.toBe('');
    expect(link.querySelector('.sr-only')?.textContent).toBe(link.title);
  });

  it('keeps support below the menu, in view however long the menu is', () => {
    expect(links().at(-1)).toBe('/support-tickets');
  });

  it('lets administrators fold their section away and remembers it', () => {
    admin.set(true);
    expect(links()).toContain('/admin/users');
    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    const fold = fixture.nativeElement.querySelector('[data-testid="fold-admin"]');
    fold.click();
    fixture.detectChanges();
    expect(fold.getAttribute('aria-expanded')).toBe('false');
    expect(links()).not.toContain('/admin/users');
    expect(links()).toContain('/playground');

    // Icons only: there is no heading to unfold it with.
    fixture.componentRef.setInput('collapsed', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/admin/users"]')).not.toBeNull();
  });
});
