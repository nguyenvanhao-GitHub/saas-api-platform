import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { WebhookWithSecret } from '../../../core/models';
import { ToastService } from '../../../core/services/toast.service';
import { TranslationService } from '../../../core/services/translation.service';
import { DialogComponent } from '../../../core/components/dialog.component';

/** The signing secret, shown once after an endpoint is created or its secret is rotated. */
@Component({
  selector: 'app-webhook-secret-dialog',
  standalone: true,
  imports: [DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-dialog
      [heading]="t('wh.secret_once_title')"
      (closed)="closed.emit()"
      [dismissible]="false"
    >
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
    </app-dialog>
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
