import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService, ToastType } from '../services/toast.service';
import { TranslationService } from '../services/translation.service';

const LOOKS: Record<ToastType, { border: string; badge: string; bar: string; icon: string }> = {
  success: {
    border: 'border-emerald-200',
    badge: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    bar: 'bg-emerald-500',
    icon: 'M5 13l4 4L19 7',
  },
  error: {
    border: 'border-rose-200',
    badge: 'bg-rose-50 border-rose-200 text-rose-700',
    bar: 'bg-rose-500',
    icon: 'M6 18L18 6M6 6l12 12',
  },
  info: {
    border: 'border-brand-200',
    badge: 'bg-brand-50 border-brand-200 text-brand-700',
    bar: 'bg-brand-500',
    icon: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  warning: {
    border: 'border-amber-200',
    badge: 'bg-amber-50 border-amber-200 text-amber-700',
    bar: 'bg-amber-500',
    icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
  },
};

/** What just happened, in the top right corner. Screen readers hear it, errors at once. */
@Component({
  selector: 'app-toast-container',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      aria-live="polite"
      class="fixed top-5 right-5 z-[9999] flex flex-col gap-3 max-w-sm sm:max-w-md w-full pointer-events-none px-4 sm:px-0"
    >
      @for (toast of toasts.toasts(); track toast.id) {
        @let look = looks[toast.type];
        <div
          [attr.role]="toast.type === 'error' ? 'alert' : 'status'"
          class="pointer-events-auto relative overflow-hidden flex items-start gap-3.5 p-4 rounded-2xl border shadow-pop bg-surface animate-in fade-in slide-in-from-top-4"
          [class]="look.border"
        >
          <div
            class="shrink-0 mt-0.5 w-8 h-8 rounded-xl border flex items-center justify-center"
            [class]="look.badge"
          >
            <svg
              class="w-4.5 h-4.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                [attr.d]="look.icon"
              />
            </svg>
          </div>

          <div class="flex-1 min-w-0 pr-1">
            <p class="text-xs font-bold uppercase tracking-wider mb-1 text-ink">
              {{ toast.title }}
            </p>
            <p class="text-xs text-ink leading-relaxed break-words whitespace-pre-line font-medium">
              {{ toast.message }}
            </p>
          </div>

          <button
            type="button"
            (click)="toasts.remove(toast.id)"
            [attr.aria-label]="i18n.t('btn.close')"
            class="shrink-0 p-1.5 text-muted hover:text-ink rounded-lg hover:bg-soft transition-colors"
          >
            <svg
              class="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>

          <!-- Time left -->
          <div
            class="absolute bottom-0 left-0 h-1 opacity-70 animate-toast-bar"
            [style.animationDuration.ms]="toast.duration"
            [class]="look.bar"
          ></div>
        </div>
      }
    </div>
  `,
})
export class ToastContainerComponent {
  protected readonly toasts = inject(ToastService);
  protected readonly i18n = inject(TranslationService);
  protected readonly looks = LOOKS;
}
