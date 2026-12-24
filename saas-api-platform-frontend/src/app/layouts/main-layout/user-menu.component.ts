import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../core/components/icon.component';
import { AuthService } from '../../core/services/auth.service';
import { TranslationService } from '../../core/services/translation.service';

/** Who is signed in; opens a menu with the account page and logout. */
@Component({
  selector: 'app-user-menu',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent, RouterLink],
  host: {
    class: 'relative block',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
  },
  template: `
    <button
      #trigger
      type="button"
      (click)="open.set(!open())"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="i18n.t('nav.user_menu')"
      data-testid="user-menu"
      class="flex items-center gap-2.5 p-1 rounded-xl hover:bg-soft text-left transition-colors"
    >
      <span
        class="w-8 h-8 shrink-0 rounded-full bg-gradient-to-br from-brand-500 to-brand-800 grid place-items-center text-xs font-bold text-white"
        aria-hidden="true"
        >{{ initials() }}</span
      >
      <span class="hidden xl:block min-w-0 pr-1.5">
        <span class="block max-w-[140px] truncate text-[13px] font-bold leading-tight text-ink">{{
          user()?.fullName
        }}</span>
        <span class="block text-[11px] text-muted">{{ role() }}</span>
      </span>
    </button>

    @if (open()) {
      <div
        class="absolute right-0 mt-2 w-64 rounded-xl border border-line bg-surface shadow-pop z-50 p-1.5"
      >
        <div class="px-3 py-2.5 mb-1 border-b border-line">
          <p class="text-sm font-bold text-ink truncate">{{ user()?.fullName }}</p>
          <p class="text-xs text-muted truncate">{{ user()?.email }}</p>
          <p class="mt-1 text-[11px] font-semibold text-brand-700">{{ role() }}</p>
        </div>
        <a routerLink="/profile" (click)="open.set(false)" [class]="itemClass">
          <app-icon name="user" class="w-4 h-4 text-muted" />{{ i18n.t('nav.profile') }}
        </a>
        <button type="button" (click)="logout.emit()" [class]="itemClass + ' text-rose-700'">
          <app-icon name="logout" class="w-4 h-4" />{{ i18n.t('btn.logout') }}
        </button>
      </div>
    }
  `,
})
export class UserMenuComponent {
  private readonly auth = inject(AuthService);
  protected readonly i18n = inject(TranslationService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  readonly logout = output<void>();
  protected readonly open = signal(false);
  protected readonly user = this.auth.currentUser;
  protected readonly itemClass =
    'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium hover:bg-soft';

  /** The first letters of the first and the last word of the name. */
  protected readonly initials = computed(() => {
    const words = (this.user()?.fullName ?? '').trim().split(/\s+/);
    const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words;
    return ends.map((word) => word.charAt(0).toUpperCase()).join('') || '?';
  });

  protected readonly role = computed(() => {
    if (this.auth.isAdmin()) return this.i18n.t('nav.platform_admin');
    const role = this.auth.organization()?.role;
    return role ? this.i18n.t('role.' + role) : '';
  });

  /** Escape. The focus goes back to the button. */
  protected close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.trigger().nativeElement.focus();
  }

  protected onDocumentClick(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }
}
