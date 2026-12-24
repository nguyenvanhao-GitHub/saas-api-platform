import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { WebhookWithSecret } from '../../../core/models';
import { ClipboardService } from '../../../core/services/clipboard.service';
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
          (click)="clipboard.copy(hook().secret, t('btn.copied'))"
          class="btn-main"
        >
          {{ t('btn.copy') }}
        </button>
      </div>
      <div class="flex justify-end">
        <button type="button" (click)="closed.emit()" class="btn-plain">
          {{ t('wh.secret_saved_btn') }}
        </button>
      </div>
    </app-dialog>
  `,
})
export class WebhookSecretDialogComponent {
  protected readonly t = inject(TranslationService).t;
  protected readonly clipboard = inject(ClipboardService);

  readonly hook = input.required<WebhookWithSecret>();
  readonly closed = output<void>();
}
