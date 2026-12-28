import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../core/components/icon.component';
import { LanguagePickerComponent } from '../../core/components/language-picker.component';
import { OrgSwitcherComponent } from '../../core/components/org-switcher.component';
import { PageTitleStrategy } from '../../core/services/page-title.strategy';
import { StatusService } from '../../core/services/status.service';
import { TranslationService } from '../../core/services/translation.service';
import { STATUS_BADGES } from './gateway-status';
import { NotificationBellComponent } from './notification-bell.component';
import { UserMenuComponent } from './user-menu.component';

/** Top bar: menu button, where the user is, gateway status, organization, notifications, language, user. */
@Component({
  selector: 'app-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    IconComponent,
    LanguagePickerComponent,
    NotificationBellComponent,
    OrgSwitcherComponent,
    RouterLink,
    UserMenuComponent,
  ],
  template: `
    <header
      class="relative z-10 h-[60px] shrink-0 px-3 sm:px-5 flex items-center justify-between gap-3 bg-surface border-b border-line"
    >
      <div class="flex items-center gap-3 min-w-0">
        <button
          type="button"
          (click)="menu.emit()"
          [attr.aria-label]="i18n.t('nav.open_menu')"
          data-testid="menu-button"
          [class]="buttonClass + ' grid md:hidden'"
        >
          <app-icon name="menu" class="w-5 h-5" />
        </button>
        <button
          type="button"
          (click)="collapse.emit()"
          [attr.aria-expanded]="!collapsed()"
          [attr.aria-label]="collapseLabel()"
          [title]="collapseLabel()"
          data-testid="collapse-button"
          [class]="buttonClass + ' hidden md:grid'"
        >
          <app-icon [name]="collapsed() ? 'menu' : 'collapse'" class="w-4.5 h-4.5" />
        </button>
        <nav
          [attr.aria-label]="i18n.t('nav.breadcrumb')"
          data-testid="breadcrumb"
          class="hidden sm:flex items-center gap-2 min-w-0 text-[13px]"
        >
          <a routerLink="/dashboard" class="hidden lg:block text-muted hover:text-ink">{{
            i18n.t('nav.home')
          }}</a>
          <span class="hidden lg:block text-faint" aria-hidden="true">/</span>
          <span class="font-bold text-ink truncate" aria-current="page">{{ page() }}</span>
        </nav>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <a
          routerLink="/status"
          target="_blank"
          class="hidden 2xl:inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold border"
          [class]="badge().tone"
        >
          <span class="w-2 h-2 rounded-full animate-pulse" [class]="badge().dot"></span>
          {{ i18n.t(badge().key) }}
        </a>
        <app-org-switcher />
        <app-notification-bell />
        <app-language-picker [compact]="true" />
        <app-user-menu (logout)="logout.emit()" />
      </div>
    </header>
  `,
})
export class AppHeaderComponent {
  protected readonly i18n = inject(TranslationService);
  private readonly status = inject(StatusService);
  private readonly pages = inject(PageTitleStrategy);

  /** The menu shows icons only. */
  readonly collapsed = input(false);
  readonly menu = output<void>();
  readonly collapse = output<void>();
  readonly logout = output<void>();

  protected readonly buttonClass =
    'place-items-center w-[38px] h-[38px] shrink-0 rounded-xl border border-line bg-soft hover:bg-hover text-body transition-colors';
  protected readonly badge = computed(() => STATUS_BADGES[this.status.overall()]);
  protected readonly page = computed(() => {
    const key = this.pages.page();
    return key ? this.i18n.t(key) : '';
  });
  protected readonly collapseLabel = computed(() =>
    this.i18n.t(this.collapsed() ? 'nav.expand_menu' : 'nav.collapse_menu'),
  );

  constructor() {
    // While the header is there, so is the console; the dot in the user menu follows too.
    this.status.watch().pipe(takeUntilDestroyed()).subscribe();
  }
}
