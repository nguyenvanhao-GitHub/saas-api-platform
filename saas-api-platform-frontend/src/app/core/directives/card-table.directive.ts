import { afterNextRender, DestroyRef, Directive, ElementRef, inject, NgZone } from '@angular/core';

/**
 * Put on the element around a table. Where the table does not fit, every row
 * becomes a card (styles.scss), so nothing hides beside the screen. The name of
 * the column is then shown next to each value; it is copied from the header.
 */
@Directive({
  selector: '[appCardTable]',
  standalone: true,
  host: { class: 'card-table' },
})
export class CardTableDirective {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const zone = inject(NgZone);
    const destroyRef = inject(DestroyRef);
    afterNextRender(() =>
      zone.runOutsideAngular(() => {
        this.label();
        const observer = new MutationObserver(() => this.label());
        observer.observe(this.host, { childList: true, characterData: true, subtree: true });
        destroyRef.onDestroy(() => observer.disconnect());
      }),
    );
  }

  private label(): void {
    const heads = Array.from(this.host.querySelectorAll('thead th'), (th) =>
      (th.textContent ?? '').trim(),
    );
    for (const row of Array.from(this.host.querySelectorAll<HTMLTableRowElement>('tbody tr'))) {
      // A row that spans the table is a message, not a record.
      if (row.cells.length !== heads.length) continue;
      heads.forEach((name, i) => {
        const cell = row.cells[i];
        if (name && cell.dataset['label'] !== name) cell.dataset['label'] = name;
      });
    }
  }
}
