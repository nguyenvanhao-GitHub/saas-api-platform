import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  viewChild,
} from '@angular/core';
import { TranslationService } from '../services/translation.service';

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';
const FIELDS = '[data-autofocus], input, select, textarea';
let nextId = 0;

/**
 * The one modal window of the console. Escape and the × close it, Tab stays
 * inside, and the focus returns to where it was. A click beside it does
 * nothing, so a half-filled form is not lost by accident.
 */
@Component({
  selector: 'app-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKeydown($event)' },
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
    >
      <div
        #panel
        role="dialog"
        aria-modal="true"
        tabindex="-1"
        [attr.aria-labelledby]="titleId"
        [style.max-width]="width()"
        class="glass-panel w-full max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-700 p-6 space-y-4 shadow-2xl outline-none"
      >
        <div class="flex items-start justify-between gap-4">
          <h2 [id]="titleId" class="text-lg font-bold text-white">{{ heading() }}</h2>
          @if (dismissible()) {
            <button
              type="button"
              (click)="close()"
              [disabled]="busy()"
              [attr.aria-label]="i18n.t('btn.close')"
              class="shrink-0 w-8 h-8 -mt-1 -mr-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-40"
            >
              &times;
            </button>
          }
        </div>
        <ng-content />
      </div>
    </div>
  `,
})
export class DialogComponent implements OnDestroy {
  /** Open dialogs, the topmost last. Only that one listens to the keyboard. */
  private static readonly open: DialogComponent[] = [];

  protected readonly i18n = inject(TranslationService);
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly before = document.activeElement as HTMLElement | null;
  protected readonly titleId = `dialog-title-${nextId++}`;

  readonly heading = input.required<string>();
  readonly width = input('32rem');
  /** While its form is being saved a dialog stays open. */
  readonly busy = input(false);
  /** Off for what is shown only once: such a dialog has its own button and no other way out. */
  readonly dismissible = input(true);
  readonly closed = output<void>();

  constructor() {
    DialogComponent.open.push(this);
    afterNextRender(() => {
      const panel = this.panel().nativeElement;
      const field = panel.querySelector<HTMLElement>('[data-autofocus]');
      (field ?? panel.querySelector<HTMLElement>(FIELDS) ?? panel).focus();
    });
  }

  ngOnDestroy(): void {
    DialogComponent.open.splice(DialogComponent.open.indexOf(this), 1);
    if (this.before?.isConnected) this.before.focus();
  }

  close(): void {
    if (this.dismissible() && !this.busy()) this.closed.emit();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (DialogComponent.open.at(-1) !== this) return;
    if (event.key === 'Escape') this.close();
    if (event.key === 'Tab') this.keepFocus(event);
  }

  private keepFocus(event: KeyboardEvent): void {
    const panel = this.panel().nativeElement;
    const stops = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (element) => !element.matches(':disabled'),
    );
    const first = stops[0];
    const last = stops[stops.length - 1];
    const active = document.activeElement;
    const outside = !panel.contains(active) || active === panel;
    if (event.shiftKey ? outside || active === first : outside || active === last) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  }
}
