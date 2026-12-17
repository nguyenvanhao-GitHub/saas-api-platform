import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { WebhookWithSecret } from '../../../core/models';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';

/** The signing secret, shown once after an endpoint is created or its secret is rotated. */
@Component({
  selector: 'app-webhook-secret-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div class="glass-panel w-full max-w-lg rounded-2xl border border-amber-500/40 p-6 space-y-4">
        <h2 class="text-lg font-bold text-white">{{ t('wh.secret_once_title') }}</h2>
        <p class="text-sm text-amber-200">{{ t('wh.secret_once_hint') }}</p>
        <p class="text-xs text-slate-400 font-mono break-all">{{ hook().targetUrl }}</p>
        <div class="flex items-center gap-2">
          <code
            class="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-emerald-300 break-all"
            >{{ hook().secret }}</code
          >
          <button
            type="button"
            (click)="copy()"
            class="px-3 py-2 rounded-xl bg-brand-600 text-white text-xs"
          >
            {{ t('btn.copy') }}
          </button>
        </div>
        <div class="flex justify-end">
          <button
            type="button"
            (click)="closed.emit()"
            class="px-4 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs"
          >
            {{ t('wh.secret_saved_btn') }}
          </button>
        </div>
      </div>
    </div>
  `,
})
export class WebhookSecretDialogComponent {
  private readonly i18n = inject(TranslationService);
  private readonly toast = inject(ToastService);

  readonly hook = input.required<WebhookWithSecret>();
  readonly closed = output<void>();

  t(key: string): string {
    return this.i18n.t(key);
  }

  copy(): void {
    void navigator.clipboard
      ?.writeText(this.hook().secret)
      .then(() => this.toast.success(this.t('btn.copied')));
  }
}
