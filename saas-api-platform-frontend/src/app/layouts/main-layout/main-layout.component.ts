import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { NotificationService } from '../../core/services/notification.service';
import { RealtimeSocketService } from '../../core/services/realtime-socket.service';
import { TranslationService } from '../../core/services/translation.service';
import { AppHeaderComponent } from './app-header.component';
import { SidebarComponent } from './sidebar.component';

/**
 * Shell of the signed-in console. From the md breakpoint up the sidebar is a
 * fixed column; on phones it is a drawer opened from the header's menu button
 * and closed by a link, the backdrop, Escape or any navigation.
 */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, SidebarComponent, AppHeaderComponent],
  host: { '(document:keydown.escape)': 'drawerOpen.set(false)' },
  template: `
    <div class="h-dvh w-full overflow-hidden bg-slate-950 flex text-slate-100 antialiased">
      @if (drawerOpen()) {
        <div
          class="fixed inset-0 z-30 bg-slate-950/70 backdrop-blur-sm md:hidden"
          data-testid="drawer-backdrop"
          (click)="drawerOpen.set(false)"
        ></div>
      }
      <app-sidebar
        data-testid="sidebar"
        class="block h-full fixed inset-y-0 left-0 z-40 transition-transform duration-200 md:static md:translate-x-0 md:z-auto shrink-0"
        [class.-translate-x-full]="!drawerOpen()"
        [class.translate-x-0]="drawerOpen()"
        (navigated)="drawerOpen.set(false)"
        (closed)="drawerOpen.set(false)"
        (logout)="logout()"
      ></app-sidebar>

      <div class="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <app-header (menu)="drawerOpen.set(true)" (logout)="logout()"></app-header>
        <main class="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 md:p-8 custom-scrollbar">
          @if (auth.currentUser()?.verificationRequired) {
            <a
              routerLink="/profile"
              class="block mb-5 rounded-xl border border-sky-400/30 bg-sky-400/10 p-4 text-sm font-medium text-sky-200 hover:underline"
              >{{ i18n.t('access.verifyFirst') }}</a
            >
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
  private readonly destroyRef = inject(DestroyRef);
  readonly i18n = inject(TranslationService);

  /** Only used below md; the sidebar is always visible on wider screens. */
  readonly drawerOpen = signal(false);

  ngOnInit(): void {
    if (this.auth.isAuthenticated()) {
      this.countUnread();
      this.realtime.connect();
      this.realtime.notification$
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.countUnread());
    }
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.drawerOpen.set(false));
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
