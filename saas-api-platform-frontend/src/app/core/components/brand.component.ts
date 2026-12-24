import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IconComponent } from './icon.component';

/** Mark and name of the product, in the colour of the text around it. */
@Component({
  selector: 'app-brand',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IconComponent],
  host: { class: 'flex items-center gap-2.5 min-w-0 font-extrabold tracking-tight' },
  template: `
    <span
      class="grid place-items-center w-7 h-7 shrink-0 rounded-lg bg-brand-600 text-white"
      aria-hidden="true"
    >
      <app-icon name="bolt" class="w-4 h-4" />
    </span>
    <span class="truncate" [class.sr-only]="markOnly()">SaaS API Hub</span>
  `,
})
export class BrandComponent {
  readonly markOnly = input(false);
}
