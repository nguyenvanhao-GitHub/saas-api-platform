import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { TranslationService } from '../services/translation.service';
import { IconComponent } from './icon.component';

const WIDTH = 288;
const MARGIN = 16;

/** An "i" that shows a longer explanation when pressed, so that pages stay short. */
@Component({
  selector: 'app-hint',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: {
    class: 'relative inline-block align-middle',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'close()',
  },
  template: `
    <button
      #trigger
      type="button"
      (click)="toggle()"
      [attr.aria-expanded]="open()"
      [attr.aria-label]="i18n.t('btn.more_info')"
      class="grid place-items-center w-6 h-6 rounded-full text-muted hover:text-brand-700 hover:bg-hover transition-colors"
    >
      <app-icon name="info" class="w-4 h-4" />
    </button>
    <span aria-live="polite">
      @if (open()) {
        <span
          data-testid="hint"
          [style.left.px]="left()"
          [style.width.px]="width"
          class="absolute top-full mt-1 z-20 block p-3 rounded-xl border border-line bg-surface shadow-pop text-left text-xs font-normal leading-relaxed text-body whitespace-normal"
          >{{ text() }}</span
        >
      }
    </span>
  `,
})
export class HintComponent {
  protected readonly i18n = inject(TranslationService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  readonly text = input.required<string>();
  protected readonly width = WIDTH;
  protected readonly open = signal(false);
  protected readonly left = signal(0);

  protected toggle(): void {
    // Moved to the left as far as it would leave the window.
    const start = this.host.nativeElement.getBoundingClientRect().left;
    this.left.set(Math.min(0, window.innerWidth - MARGIN - WIDTH - start));
    this.open.update((open) => !open);
  }

  protected close(): void {
    if (!this.open()) return;
    this.open.set(false);
    this.trigger().nativeElement.focus();
  }

  protected onDocumentClick(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }
}
