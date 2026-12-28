import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { BrandComponent } from '../../core/components/brand.component';
import { IconComponent } from '../../core/components/icon.component';
import { AuthService } from '../../core/services/auth.service';
import { TranslationService } from '../../core/services/translation.service';
import { NAV_FOOTER, NAV_SECTIONS } from './nav-items';

const ADMIN_FOLDED_KEY = 'console.menu.admin.folded';

/** Brand and menu. A fixed column on desktop, icons only when collapsed, a drawer on phones. */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BrandComponent, IconComponent, NgTemplateOutlet, RouterLink, RouterLinkActive],
  template: `
    <aside
      class="h-full flex flex-col overflow-hidden bg-gradient-to-b from-navy to-navy-deep text-navy-text"
      [class]="collapsed() ? 'w-14' : 'w-60'"
    >
      <div
        class="h-[60px] shrink-0 flex items-center justify-between"
        [class]="collapsed() ? 'px-3.5' : 'px-4'"
      >
        <a routerLink="/dashboard" class="min-w-0 rounded-lg" (click)="navigated.emit()">
          <app-brand class="text-white text-[15px]" [markOnly]="collapsed()" />
        </a>
        <button
          type="button"
          (click)="closed.emit()"
          [attr.aria-label]="i18n.t('nav.close_menu')"
          class="md:hidden p-2 rounded-lg hover:text-white hover:bg-white/10"
        >
          <app-icon name="close" class="w-4 h-4" />
        </button>
      </div>

      <nav
        class="flex-1 min-h-0 flex flex-col"
        [attr.aria-label]="i18n.t('nav.menu')"
        data-testid="sidebar-nav"
      >
        <div
          class="menu-scroll flex-1 pt-1 pb-3 overflow-y-auto overflow-x-hidden"
          [class]="collapsed() ? 'px-2' : 'px-2.5'"
        >
          @for (section of sections(); track section.title) {
            <div
              [attr.role]="section.title ? 'group' : null"
              [attr.aria-label]="section.title ? i18n.t(section.title) : null"
            >
              @if (collapsed()) {
                @if (!$first) {
                  <div class="my-2 mx-2 border-t border-white/10"></div>
                }
              } @else if (section.adminOnly) {
                <button
                  type="button"
                  (click)="toggleAdmin()"
                  [attr.aria-expanded]="!adminFolded()"
                  data-testid="fold-admin"
                  [class]="headingClass + ' w-full flex items-center justify-between rounded-lg'"
                >
                  <span class="truncate">{{ i18n.t(section.title!) }}</span>
                  <app-icon
                    name="chevron"
                    class="w-3.5 h-3.5 transition-transform"
                    [class.-rotate-90]="adminFolded()"
                  />
                </button>
              } @else if (section.title) {
                <p [class]="headingClass" aria-hidden="true">{{ i18n.t(section.title) }}</p>
              }
              @if (collapsed() || !section.adminOnly || !adminFolded()) {
                @for (item of section.items; track item.route) {
                  <ng-container [ngTemplateOutlet]="entry" [ngTemplateOutletContext]="{ item }" />
                }
              }
            </div>
          }
        </div>
        <div
          class="shrink-0 py-2 border-t border-white/10"
          [class]="collapsed() ? 'px-2' : 'px-2.5'"
        >
          <ng-container [ngTemplateOutlet]="entry" [ngTemplateOutletContext]="{ item: footer }" />
        </div>
      </nav>
    </aside>

    <ng-template #entry let-item="item">
      <a
        #link
        [routerLink]="item.route"
        routerLinkActive="nav-active"
        (isActiveChange)="$event && show(link)"
        ariaCurrentWhenActive="page"
        (click)="navigated.emit()"
        [title]="collapsed() ? i18n.t(item.label) : ''"
        class="w-full flex items-center gap-2.5 h-[34px] mb-0.5 rounded-lg text-[13px] font-medium transition-colors hover:bg-white/[.07] hover:text-white"
        [class]="collapsed() ? 'justify-center' : 'px-2.5'"
      >
        <app-icon [name]="item.icon" class="w-4 h-4" />
        <span class="truncate" [class.sr-only]="collapsed()">{{ i18n.t(item.label) }}</span>
      </a>
    </ng-template>
  `,
})
export class SidebarComponent {
  private readonly auth = inject(AuthService);
  protected readonly i18n = inject(TranslationService);
  protected readonly footer = NAV_FOOTER;
  protected readonly headingClass =
    'px-2.5 pt-3.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-navy-label';

  /** Icons only; the names are then shown on hover. */
  readonly collapsed = input(false);

  /** A menu link was followed (the drawer closes on phones). */
  readonly navigated = output<void>();
  readonly closed = output<void>();

  /** Administrators can fold their section away; the browser remembers it. */
  protected readonly adminFolded = signal(localStorage.getItem(ADMIN_FOLDED_KEY) === '1');

  /** Sections and links the member may open in the active organization. */
  protected readonly sections = computed(() => {
    const isAdmin = this.auth.isAdmin();
    return NAV_SECTIONS.filter((section) => !section.adminOnly || isAdmin)
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => !item.permission || this.auth.can(item.permission)),
      }))
      .filter((section) => section.items.length > 0);
  });

  protected toggleAdmin(): void {
    this.adminFolded.update((folded) => !folded);
    localStorage.setItem(ADMIN_FOLDED_KEY, this.adminFolded() ? '1' : '0');
  }

  /** The menu can be longer than the window: the open page is always in view. */
  protected show(link: HTMLElement): void {
    link.scrollIntoView?.({ block: 'nearest' });
  }
}
