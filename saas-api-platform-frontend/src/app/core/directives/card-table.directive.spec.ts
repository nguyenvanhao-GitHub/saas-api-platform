import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CardTableDirective } from './card-table.directive';

@Component({
  standalone: true,
  imports: [CardTableDirective],
  template: `
    <div appCardTable>
      <table>
        <thead>
          <tr>
            <th>{{ first() }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row) {
            <tr>
              <td>{{ row }}</td>
              <td><button>Delete</button></td>
            </tr>
          } @empty {
            <tr>
              <td colspan="2">Nothing yet</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
class HostComponent {
  readonly first = signal('Name');
  readonly rows = signal<string[]>([]);
}

describe('CardTableDirective', () => {
  it('names every value after its column, also for later rows and another language', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.autoDetectChanges();
    const labels = async () => {
      fixture.detectChanges();
      await new Promise((resolve) => setTimeout(resolve));
      const cells: HTMLElement[] = [...fixture.nativeElement.querySelectorAll('td')];
      return cells.map((cell) => cell.dataset['label']);
    };
    // A message over the whole width is not a value, and neither are the buttons.
    expect(await labels()).toEqual([undefined]);
    fixture.componentInstance.rows.set(['Backend']);
    expect(await labels()).toEqual(['Name', undefined]);
    fixture.componentInstance.first.set('Tên');
    expect(await labels()).toEqual(['Tên', undefined]);
  });
});
