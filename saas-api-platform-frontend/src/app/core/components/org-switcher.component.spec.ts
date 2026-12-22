import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { routes } from '../../app.routes';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../services/toast.service';
import { TranslationService } from '../services/translation.service';
import { OrgSwitcherComponent } from './org-switcher.component';

let opened: string[] = [];

/** Reads the organization once, when it opens, like the pages of the console do. */
@Component({ standalone: true, template: '' })
class PageComponent {
  constructor() {
    opened.push(TestBed.inject(AuthService).organization()!.id);
  }
}

/** The real route table with its guards and redirects; only the pages are replaced. */
function withFakePages(table: Routes): Routes {
  return table.map((route) => ({
    ...route,
    ...(route.loadComponent ? { loadComponent: () => PageComponent } : {}),
    ...(route.component ? { component: undefined } : {}),
    ...(route.children ? { children: withFakePages(route.children) } : {}),
  }));
}

describe('OrgSwitcherComponent', () => {
  const organization = signal({ id: 'org-a', name: 'A', role: 'OWNER' });
  const permissions = signal(new Set(['apikey:read']));
  const auth = {
    organization,
    isAuthenticated: () => true,
    isAdmin: () => false,
    can: (permission: string) => permissions().has(permission),
    switchOrganization: (id: string) => {
      organization.set({ id, name: 'B', role: 'VIEWER' });
      return of({});
    },
  };

  beforeEach(() => {
    opened = [];
    organization.set({ id: 'org-a', name: 'A', role: 'OWNER' });
    permissions.set(new Set(['apikey:read']));
    TestBed.configureTestingModule({
      providers: [
        provideRouter(withFakePages(routes)),
        { provide: AuthService, useValue: auth },
        { provide: ToastService, useValue: { success: jest.fn(), error: jest.fn() } },
        { provide: TranslationService, useValue: { t: (key: string) => key } },
      ],
    });
  });

  async function switchOn(url: string): Promise<string> {
    const harness = await RouterTestingHarness.create(url);
    const switcher = TestBed.createComponent(OrgSwitcherComponent).componentInstance;
    switcher.switchTo({ id: 'org-b', name: 'B' } as never);
    await harness.fixture.whenStable();
    return TestBed.inject(Router).url;
  }

  it.each(['/dashboard', '/api-keys', '/marketplace'])(
    'opens %s again, so it loads the new organization',
    async (url) => {
      expect(await switchOn(url)).toBe(url);
      expect(opened).toEqual(['org-a', 'org-b']);
    },
  );

  it('leaves a page the user may not see in the new organization', async () => {
    const switchOrganization = auth.switchOrganization;
    auth.switchOrganization = (id) => {
      permissions.set(new Set());
      return switchOrganization(id);
    };
    expect(await switchOn('/api-keys')).toBe('/dashboard');
    expect(opened).toEqual(['org-a', 'org-b']);
    auth.switchOrganization = switchOrganization;
  });
});
