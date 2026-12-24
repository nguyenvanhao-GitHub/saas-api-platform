import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { environment } from '../../../environments/environment';
import { BrandComponent } from '../../core/components/brand.component';
import { IconComponent } from '../../core/components/icon.component';
import { AuthService } from '../../core/services/auth.service';
import { StatusService } from '../../core/services/status.service';
import { TranslationService } from '../../core/services/translation.service';
import { STATUS_BADGES } from './gateway-status';
import { NAV_SECTIONS, NavItem } from './nav-items';

/** Brand, menu and logout. A fixed column on desktop, icons only when collapsed, a drawer on phones. */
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
        class="menu-scroll flex-1 pb-3 overflow-y-auto overflow-x-hidden"
        [class]="collapsed() ? 'px-2' : 'px-2.5'"
        [attr.aria-label]="i18n.t('nav.menu')"
        data-testid="sidebar-nav"
      >
        @for (section of sections(); track section.title) {
          <div role="group" [attr.aria-label]="i18n.t(section.title)">
            @if (collapsed()) {
              @if (!$first) {
                <div class="my-2 mx-2 border-t border-white/10"></div>
              }
            } @else {
              <p
                class="px-2.5 pt-3.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-navy-label"
                aria-hidden="true"
              >
                {{ i18n.t(section.title) }}
              </p>
            }
            @for (item of section.items; track item.label) {
              @if (item.external; as place) {
                <a
                  [href]="outside()[place]"
                  target="_blank"
                  rel="noopener"
                  [title]="tip(item)"
                  [class]="linkClass()"
                >
                  <ng-container [ngTemplateOutlet]="face" [ngTemplateOutletContext]="{ item }" />
                </a>
              } @else if (item.statusDot) {
                <a
                  [routerLink]="item.route"
                  target="_blank"
                  [title]="i18n.t(status().key)"
                  [class]="linkClass()"
                >
                  <ng-container [ngTemplateOutlet]="face" [ngTemplateOutletContext]="{ item }" />
                </a>
              } @else {
                <a
                  #link
                  [routerLink]="item.route"
                  routerLinkActive="nav-active"
                  (isActiveChange)="$event && show(link)"
                  ariaCurrentWhenActive="page"
                  (click)="navigated.emit()"
                  [title]="tip(item)"
                  [class]="linkClass()"
                >
                  <ng-container [ngTemplateOutlet]="face" [ngTemplateOutletContext]="{ item }" />
                </a>
              }
            }
          </div>
        }
      </nav>

      <div class="shrink-0 py-2 border-t border-white/10" [class]="collapsed() ? 'px-2' : 'px-2.5'">
        <button
          type="button"
          (click)="logout.emit()"
          [title]="collapsed() ? i18n.t('btn.logout') : ''"
          [class]="linkClass() + ' hover:!bg-rose-500/20'"
        >
          <app-icon name="logout" class="w-4 h-4" />
          <span [class.sr-only]="collapsed()">{{ i18n.t('btn.logout') }}</span>
        </button>
      </div>
    </aside>

    <ng-template #face let-item="item">
      @if (item.icon) {
        <app-icon [name]="item.icon" class="w-4 h-4" />
      } @else {
        <span class="w-4 grid place-items-center shrink-0">
          <span
            class="w-2 h-2 rounded-full animate-pulse"
            data-testid="status-dot"
            [class]="status().dot"
          ></span>
        </span>
      }
      <span class="truncate" [class.sr-only]="collapsed()">{{ i18n.t(item.label) }}</span>
    </ng-template>
  `,
})
export class SidebarComponent {
  private readonly auth = inject(AuthService);
  protected readonly i18n = inject(TranslationService);
  private readonly statusService = inject(StatusService);
  protected readonly status = computed(() => STATUS_BADGES[this.statusService.overall()]);

  /** Icons only; the names are then shown on hover. */
  readonly collapsed = input(false);

  /** A menu link was followed (the drawer closes on phones). */
  readonly navigated = output<void>();
  readonly closed = output<void>();
  readonly logout = output<void>();

  /** The portal serves every language under its own prefix; the API reference is the backend's Swagger UI. */
  protected readonly outside = computed(() => ({
    'portal-docs': `${environment.portalUrl}/${this.i18n.currentLang()}/docs`,
    'api-reference': environment.apiBaseUrl.startsWith('http')
      ? `${new URL(environment.apiBaseUrl).origin}/docs`
      : '/docs',
  }));

  protected readonly linkClass = computed(
    () =>
      'w-full flex items-center gap-2.5 h-[34px] mb-0.5 rounded-lg text-[13px] font-medium transition-colors hover:bg-white/[.07] hover:text-white ' +
      (this.collapsed() ? 'justify-center' : 'px-2.5'),
  );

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

  /** The menu can be longer than the window: the open page is always in view. */
  protected show(link: HTMLElement): void {
    link.scrollIntoView?.({ block: 'nearest' });
  }

  protected tip(item: NavItem): string {
    return this.collapsed() ? this.i18n.t(item.label) : '';
  }
}
