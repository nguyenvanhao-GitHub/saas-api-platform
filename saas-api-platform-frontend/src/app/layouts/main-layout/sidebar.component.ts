import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { StatusService } from '../../core/services/status.service';
import { TranslationService } from '../../core/services/translation.service';
import { STATUS_BADGES } from './gateway-status';
import { NAV_ICONS, NAV_SECTIONS, NavIcon, NavItem } from './nav-items';

const ACTIVE = 'bg-brand-600/20 text-brand-300 font-semibold border-l-2 border-brand-500';
const ACTIVE_ADMIN = 'bg-rose-600/20 text-rose-300 font-semibold border-l-2 border-rose-500';

/** Brand, menu and signed-in user. Used as a fixed column on desktop and as a drawer on phones. */
@Component({
  selector: 'app-sidebar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <aside
      class="w-72 h-full bg-slate-900/95 border-r border-slate-800 flex flex-col backdrop-blur-xl shadow-2xl overflow-hidden"
    >
      <div
        class="h-16 px-5 flex items-center justify-between border-b border-slate-800/90 bg-slate-950/40"
      >
        <div class="flex items-center gap-3">
          <div
            class="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-brand-500/25 ring-1 ring-white/20"
          >
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                [attr.d]="icon('bolt')"
              />
            </svg>
          </div>
          <div>
            <span class="font-black text-sm tracking-tight text-white block uppercase"
              >SaaS API Hub</span
            >
            <span class="text-[10px] text-brand-400 font-mono tracking-wider font-semibold">{{
              auth.organization()?.name
            }}</span>
          </div>
        </div>
        <button
          type="button"
          (click)="closed.emit()"
          [attr.aria-label]="i18n.t('nav.close_menu')"
          class="md:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
        >
          ✕
        </button>
      </div>

      <nav
        class="flex-1 px-3.5 py-5 space-y-6 overflow-y-auto custom-scrollbar"
        data-testid="sidebar-nav"
      >
        @for (section of sections(); track section.title) {
          <div [class]="section.adminOnly ? 'pt-2 border-t border-slate-800/80' : ''">
            <div class="px-2.5 mb-2 flex items-center justify-between">
              <span
                class="text-[11px] font-bold uppercase tracking-wider"
                [class]="section.adminOnly ? 'text-rose-400' : 'text-slate-400'"
                >{{ i18n.t(section.title) }}</span
              >
              @if (section.adminOnly) {
                <span
                  class="text-[9px] bg-rose-500/20 text-rose-300 border border-rose-500/30 px-1.5 rounded font-mono"
                  >ADMIN</span
                >
              }
            </div>
            <div class="space-y-1">
              @for (item of section.items; track item.label) {
                @if (item.external) {
                  <a [href]="portalDocsUrl()" target="_blank" rel="noopener" [class]="linkClass">
                    <svg
                      [class]="iconClass(item)"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        [attr.d]="icon(item.icon)"
                      />
                    </svg>
                    <span>{{ i18n.t(item.label) }}</span>
                  </a>
                } @else if (item.statusDot) {
                  <a
                    [routerLink]="item.route"
                    target="_blank"
                    [title]="i18n.t(status().key)"
                    [class]="linkClass"
                  >
                    <span
                      class="w-2 h-2 rounded-full animate-pulse"
                      data-testid="status-dot"
                      [class]="status().dot"
                    ></span>
                    <span>{{ i18n.t(item.label) }}</span>
                  </a>
                } @else {
                  <a
                    [routerLink]="item.route"
                    [routerLinkActive]="section.adminOnly ? activeAdmin : active"
                    (click)="navigated.emit()"
                    [class]="linkClass"
                  >
                    <svg
                      [class]="iconClass(item)"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                        [attr.d]="icon(item.icon)"
                      />
                    </svg>
                    <span>{{ i18n.t(item.label) }}</span>
                  </a>
                }
              }
            </div>
          </div>
        }
      </nav>

      <div class="p-3.5 border-t border-slate-800/90 bg-slate-950/60">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 overflow-hidden">
            <div
              class="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-indigo-600 border border-brand-400/30 flex items-center justify-center font-bold text-white text-sm shrink-0 shadow-md"
            >
              {{ auth.currentUser()?.fullName?.charAt(0) || 'U' }}
            </div>
            <div class="truncate">
              <div class="flex items-center gap-1.5">
                <p class="text-xs font-bold text-white truncate">
                  {{ auth.currentUser()?.fullName || 'User' }}
                </p>
                @if (auth.isAdmin()) {
                  <span
                    class="px-1 rounded text-[9px] bg-rose-500/20 text-rose-400 font-bold border border-rose-500/30"
                    >ADMIN</span
                  >
                }
              </div>
              <p class="text-[11px] text-slate-400 truncate font-mono">
                {{ auth.currentUser()?.email }}
              </p>
            </div>
          </div>
          <button
            type="button"
            (click)="logout.emit()"
            [title]="i18n.t('btn.logout')"
            [attr.aria-label]="i18n.t('btn.logout')"
            class="p-2 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-all border border-transparent hover:border-rose-500/20"
          >
            <svg class="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                [attr.d]="logoutIcon"
              />
            </svg>
          </button>
        </div>
      </div>
    </aside>
  `,
})
export class SidebarComponent {
  readonly auth = inject(AuthService);
  readonly i18n = inject(TranslationService);
  private readonly statusService = inject(StatusService);
  protected readonly status = computed(() => STATUS_BADGES[this.statusService.overall()]);

  /** A menu link was followed (the drawer closes on phones). */
  readonly navigated = output<void>();
  readonly closed = output<void>();
  readonly logout = output<void>();

  /** The portal serves every language under its own prefix; open the docs in the console's. */
  readonly portalDocsUrl = computed(
    () => `${environment.portalUrl}/${this.i18n.currentLang()}/docs`,
  );
  readonly active = ACTIVE;
  readonly activeAdmin = ACTIVE_ADMIN;
  readonly linkClass =
    'flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-slate-800/70 hover:text-white transition-all group';
  readonly logoutIcon =
    'M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1';

  /** Sections and links the member may open in the active organization. */
  readonly sections = computed(() => {
    const isAdmin = this.auth.isAdmin();
    return NAV_SECTIONS.filter((section) => !section.adminOnly || isAdmin)
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => !item.permission || this.auth.can(item.permission)),
      }))
      .filter((section) => section.items.length > 0);
  });

  icon(name: NavIcon | undefined): string {
    return name ? NAV_ICONS[name] : '';
  }

  iconClass(item: NavItem): string {
    return `w-4 h-4 text-slate-400 transition-colors ${item.hover ?? ''}`;
  }
}
