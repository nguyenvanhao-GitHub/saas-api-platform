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
            <div class="h-12 rounded-xl bg-soft animate-pulse"></div>
          }
        </div>
      }
      @case ('failed') {
        <div
          role="alert"
          data-testid="load-failed"
          class="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50"
        >
          <div>
            <p class="text-sm font-semibold text-rose-700">{{ i18n.t('common.load_failed') }}</p>
            <p class="text-xs text-muted mt-1">
              {{ of().detail() || i18n.t('common.load_failed_hint') }}
            </p>
          </div>
          <button type="button" (click)="retry.emit()" class="btn-plain shrink-0">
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
