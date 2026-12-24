import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { RealtimeSocketService } from '../../core/services/realtime-socket.service';
import { ToastService } from '../../core/services/toast.service';
import { TranslationService } from '../../core/services/translation.service';
import { reenter } from '../../core/utils/reenter';
import { AppHeaderComponent } from './app-header.component';
import { SidebarComponent } from './sidebar.component';

const COLLAPSED_KEY = 'console.menu.collapsed';

/**
 * Shell of the signed-in console. From the md breakpoint up the sidebar is a
 * fixed column; on phones it is a drawer opened from the header's menu button
 * and closed by a link, the backdrop, Escape or any navigation.
 */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, SidebarComponent, AppHeaderComponent],
  host: { '(document:keydown.escape)': 'closeDrawer()' },
  template: `
    <button
      type="button"
      (click)="showPage()"
      class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-brand-600 focus:text-white focus:text-sm"
    >
      {{ i18n.t('nav.skip') }}
    </button>
    <div class="h-dvh w-full overflow-hidden bg-canvas flex text-ink antialiased">
      @if (drawerOpen()) {
        <div
          class="fixed inset-0 z-30 bg-navy-deep/50 md:hidden"
          data-testid="drawer-backdrop"
          (click)="closeDrawer()"
        ></div>
      }
      <!-- Off screen it must not take the keyboard focus either. -->
      <app-sidebar
        #sidebar
        data-testid="sidebar"
        class="block h-full fixed inset-y-0 left-0 z-40 transition-transform duration-200 md:static md:translate-x-0 md:z-auto shrink-0"
        [collapsed]="collapsed() && wide()"
        [attr.inert]="wide() || drawerOpen() ? null : ''"
        [class.-translate-x-full]="!drawerOpen()"
        [class.translate-x-0]="drawerOpen()"
        (navigated)="drawerOpen.set(false)"
        (closed)="closeDrawer()"
        (logout)="logout()"
      ></app-sidebar>

      <div class="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <app-header
          [collapsed]="collapsed()"
          (menu)="openDrawer()"
          (collapse)="toggleMenu()"
          (logout)="logout()"
        />
        <main
          #page
          tabindex="-1"
          class="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-5 lg:p-6 outline-none"
        >
          @if (auth.currentUser()?.verificationRequired) {
            <a
              routerLink="/profile"
              class="block mb-5 rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm font-medium text-brand-700 hover:underline"
              >{{ i18n.t('access.verifyFirst') }}</a
            >
          }
          @if (suspended()) {
            <div
              role="status"
              data-testid="suspended"
              class="mb-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"
            >
              <strong class="block font-semibold">{{ i18n.t('org.suspended_title') }}</strong>
              {{ i18n.t('org.suspended_text') }}
              <a routerLink="/support-tickets" class="font-semibold underline">{{
                i18n.t('org.suspended_ask')
              }}</a>
            </div>
          }
          <router-outlet></router-outlet>
        </main>
      </div>
    </div>
  `,
})
export class MainLayoutComponent implements OnInit {
  readonly auth = inject(AuthService);
  private readonly notifications = inject(NotificationService);
  private readonly realtime = inject(RealtimeSocketService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  readonly i18n = inject(TranslationService);

  private readonly page = viewChild.required<ElementRef<HTMLElement>>('page');
  private readonly sidebar = viewChild.required('sidebar', { read: ElementRef });

  protected readonly suspended = computed(() => this.auth.organization()?.suspended ?? false);

  /** Only used below md; the sidebar is always visible on wider screens. */
  readonly drawerOpen = signal(false);
  protected readonly wide = signal(true);
  /** On wider screens the menu can be reduced to its icons; the browser remembers it. */
  protected readonly collapsed = signal(localStorage.getItem(COLLAPSED_KEY) === '1');
  private openedFrom: HTMLElement | null = null;
  private shown?: string;

  constructor() {
    const media = window.matchMedia?.('(min-width: 768px)');
    if (!media) return;
    const update = () => this.wide.set(media.matches);
    update();
    media.addEventListener('change', update);
    this.destroyRef.onDestroy(() => media.removeEventListener('change', update));
  }

  ngOnInit(): void {
    if (this.auth.isAuthenticated()) {
      this.countUnread();
      this.realtime.connect();
      this.realtime.notification$
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(({ payload }) => {
          this.countUnread();
          // Suspended, or let go on: the banner reads it from the session.
          if ((payload as { event?: string } | null)?.event === 'organization:status')
            this.auth.refreshAccessToken().subscribe({ error: () => undefined });
        });
    }
    // The page on screen is about the organization the session has left.
    this.auth.moved$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((session) => {
      const { email, organization } = session;
      this.toast.info(this.i18n.t('session.moved', { email, name: organization.name }));
      void reenter(this.router);
    });
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(({ urlAfterRedirects }) => {
        this.drawerOpen.set(false);
        const page = urlAfterRedirects.split(/[?#]/)[0];
        if (this.shown !== undefined && this.shown !== page) this.showPage();
        this.shown = page;
      });
  }

  /** A new page is read from its beginning, also by who uses a keyboard or a screen reader. */
  protected showPage(): void {
    const page = this.page().nativeElement;
    page.scrollTop = 0;
    page.focus({ preventScroll: true });
  }

  protected toggleMenu(): void {
    this.collapsed.update((value) => !value);
    localStorage.setItem(COLLAPSED_KEY, this.collapsed() ? '1' : '0');
  }

  protected openDrawer(): void {
    this.openedFrom = document.activeElement as HTMLElement | null;
    this.drawerOpen.set(true);
    afterNextRender(
      () => (this.sidebar().nativeElement as HTMLElement).querySelector('button')?.focus(),
      { injector: this.injector },
    );
  }

  protected closeDrawer(): void {
    if (!this.drawerOpen()) return;
    this.drawerOpen.set(false);
    this.openedFrom?.focus();
  }

  /** The bell keeps its last number when this fails; the next event asks again. */
  private countUnread(): void {
    this.notifications.fetchUnreadCount().subscribe({ error: () => undefined });
  }

  logout(): void {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
