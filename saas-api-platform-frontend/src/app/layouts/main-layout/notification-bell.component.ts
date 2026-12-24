import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { LoadStateComponent } from '../../core/components/load-state.component';
import { AppNotification } from '../../core/models';
import { LocalizedDatePipe } from '../../core/pipes/localized-date.pipe';
import { NotificationService } from '../../core/services/notification.service';
import { RealtimeSocketService } from '../../core/services/realtime-socket.service';
import { ToastService } from '../../core/services/toast.service';
import { TranslationService } from '../../core/services/translation.service';
import { loader } from '../../core/utils/loader';

/** How many more notifications each "show older" brings, and the most the API gives at once. */
const STEP = 20;
const MOST = 100;

/** Bell with the unread count; the list opens below it and closes on an outside click or Escape. */
@Component({
  selector: 'app-notification-bell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadStateComponent, LocalizedDatePipe],
  template: `
    <div class="relative">
      <button
        type="button"
        (click)="toggle()"
        [attr.aria-expanded]="open()"
        [attr.aria-label]="i18n.t('notif.title')"
        class="relative p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/80 transition-all flex items-center justify-center hover:border-slate-600"
      >
        <svg class="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="2"
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
        @if (notifications.unreadCount() > 0) {
          <span
            class="absolute -top-1 -right-1 px-1.5 py-0.5 text-[10px] font-bold text-white bg-rose-500 rounded-full animate-pulse shadow-md shadow-rose-500/40"
          >
            {{ notifications.unreadCount() > 99 ? '99+' : notifications.unreadCount() }}
          </span>
        }
      </button>

      @if (open()) {
        <div
          class="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 mt-2 sm:w-96 rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl z-50 overflow-hidden"
        >
          <div
            class="p-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-950/70"
          >
            <div class="flex items-center gap-2">
              <span class="font-bold text-xs uppercase tracking-wider text-white"
                >🔔 {{ i18n.t('notif.title') }}</span
              >
              <span
                class="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-brand-500/20 text-brand-300 border border-brand-500/30"
              >
                {{ notifications.unreadCount() }} {{ i18n.t('notif.new') }}
              </span>
            </div>
            @if (notifications.unreadCount() > 0) {
              <button
                type="button"
                (click)="markAllAsRead()"
                class="text-xs text-brand-400 hover:text-brand-300 font-medium transition-colors"
              >
                {{ i18n.t('notif.mark_all_read') }}
              </button>
            }
          </div>

          <app-load-state
            [of]="loading"
            (retry)="load()"
            class="max-h-80 overflow-y-auto divide-y divide-slate-800/60"
          >
            @for (n of notifications.notifications(); track n.id) {
              <button
                type="button"
                (click)="read(n)"
                class="w-full text-left p-3.5 hover:bg-slate-800/50 transition-all cursor-pointer flex gap-3 items-start"
                [class.bg-slate-800]="!n.isRead"
              >
                <div
                  class="w-2 h-2 mt-1.5 rounded-full shrink-0"
                  [class.bg-brand-400]="!n.isRead"
                  [class.bg-slate-700]="n.isRead"
                ></div>
                <div class="flex-1 min-w-0">
                  <p class="text-xs font-bold text-slate-200">{{ n.title }}</p>
                  <p class="text-[11px] text-slate-400 line-clamp-3 mt-0.5 leading-relaxed">
                    {{ n.content }}
                  </p>
                  <span class="text-[10px] text-slate-400 mt-1 block">{{
                    n.createdAt | appDate: 'short'
                  }}</span>
                </div>
              </button>
            } @empty {
              <div class="p-8 text-center text-slate-400 text-xs">{{ i18n.t('notif.empty') }}</div>
            }
            @if (more()) {
              <button
                type="button"
                (click)="loadOlder()"
                class="w-full p-3 text-xs font-medium text-brand-400 hover:text-brand-300"
              >
                {{ i18n.t('notif.older') }}
              </button>
            }
          </app-load-state>
        </div>
      }
    </div>
  `,
})
export class NotificationBellComponent {
  readonly notifications = inject(NotificationService);
  readonly i18n = inject(TranslationService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private size = STEP;

  readonly open = signal(false);
  protected readonly loading = loader();
  protected readonly more = signal(false);

  constructor() {
    inject(RealtimeSocketService)
      .notification$.pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.open()) this.load();
      });
  }

  protected load(): void {
    this.loading.run(this.notifications.getMyNotifications(this.size), ({ data }) =>
      this.more.set(data.totalElements > data.content.length && this.size < MOST),
    );
  }

  protected loadOlder(): void {
    this.size += STEP;
    this.load();
  }

  toggle(): void {
    this.open.update((v) => !v);
    if (!this.open()) return;
    this.size = STEP;
    this.load();
  }

  /** Reading one also opens the page it is about. */
  protected read(n: AppNotification): void {
    if (!n.isRead) {
      this.notifications.markAsRead(n.id).subscribe({ error: () => this.failed() });
    }
    if (!n.page) return;
    this.open.set(false);
    void this.router.navigateByUrl(n.page);
  }

  markAllAsRead(): void {
    this.notifications.markAllAsRead().subscribe({ error: () => this.failed() });
  }

  private failed(): void {
    this.toast.error(this.i18n.t('common.action_failed'));
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.open.set(false);
  }
}
