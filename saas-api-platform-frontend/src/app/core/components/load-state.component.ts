import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { TranslationService } from '../services/translation.service';
import { Loader } from '../utils/loader';

/** Shows its content once it is loaded; until then a placeholder, or the failure with a retry. */
@Component({
  selector: 'app-load-state',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @switch (of().status()) {
      @case ('loading') {
        <div
          role="status"
          data-testid="loading"
          class="space-y-3 p-4"
          [attr.aria-label]="i18n.t('common.loading')"
        >
          @for (row of [1, 2, 3]; track row) {
            <div class="h-12 rounded-xl bg-slate-800/50 animate-pulse"></div>
          }
        </div>
      }
      @case ('failed') {
        <div
          role="alert"
          data-testid="load-failed"
          class="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-rose-500/30 bg-rose-500/5"
        >
          <div>
            <p class="text-sm font-semibold text-rose-300">{{ i18n.t('common.load_failed') }}</p>
            <p class="text-xs text-slate-400 mt-1">
              {{ of().detail() || i18n.t('common.load_failed_hint') }}
            </p>
          </div>
          <button
            type="button"
            (click)="retry.emit()"
            class="shrink-0 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold"
          >
            {{ i18n.t('common.retry') }}
          </button>
        </div>
      }
      @default {
        <ng-content />
      }
    }
  `,
})
export class LoadStateComponent {
  protected readonly i18n = inject(TranslationService);
  readonly of = input.required<Loader>();
  readonly retry = output<void>();
}
