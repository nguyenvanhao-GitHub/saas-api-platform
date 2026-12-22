import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { ConfirmService } from '../services/confirm.service';
import { TranslationService } from '../services/translation.service';
import { DialogComponent } from './dialog.component';

/** Shows the question of ConfirmService. Leaving the page answers no. */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DialogComponent],
  template: `
    @if (confirm.question(); as question) {
      <app-dialog
        [heading]="i18n.t('common.confirm_title')"
        width="28rem"
        (closed)="confirm.reply(false)"
      >
        <p data-testid="confirm-message" class="text-sm text-slate-300 whitespace-pre-line">
          {{ question.message }}
        </p>
        <div class="flex justify-end gap-3 pt-2">
          <button
            type="button"
            data-autofocus
            data-testid="confirm-no"
            (click)="confirm.reply(false)"
            class="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold"
          >
            {{ i18n.t('common.no') }}
          </button>
          <button
            type="button"
            data-testid="confirm-yes"
            (click)="confirm.reply(true)"
            class="px-4 py-2 rounded-xl text-white text-xs font-semibold"
            [class]="
              question.danger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-brand-600 hover:bg-brand-500'
            "
          >
            {{ question.action }}
          </button>
        </div>
      </app-dialog>
    }
  `,
})
export class ConfirmDialogComponent {
  protected readonly confirm = inject(ConfirmService);
  protected readonly i18n = inject(TranslationService);

  constructor() {
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationStart) this.confirm.reply(false);
      });
  }
}
