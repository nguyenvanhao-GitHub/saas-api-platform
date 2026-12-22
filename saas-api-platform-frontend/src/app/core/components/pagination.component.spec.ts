import { TestBed } from '@angular/core/testing';
import { TranslationService } from '../services/translation.service';
import { PaginationComponent } from './pagination.component';

function render(inputs: Partial<PaginationComponent>): HTMLElement {
  TestBed.configureTestingModule({
    imports: [PaginationComponent],
    providers: [{ provide: TranslationService, useValue: { t: (key: string) => key } }],
  });
  const fixture = TestBed.createComponent(PaginationComponent);
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('PaginationComponent', () => {
  it('shows the current page size on first render', () => {
    const select = render({ pageSize: 25, totalElements: 60, totalPages: 3 }).querySelector(
      'select',
    );
    expect(select?.value).toBe('25');
  });

  it.each([
    [0, 0, '0 - 0'],
    [0, 3, '1 - 3'],
    [2, 23, '21 - 23'],
  ])('counts rows on page %i of %i records as "%s"', (currentPage, totalElements, expected) => {
    const page = render({ currentPage, totalElements, pageSize: 10 });
    expect(page.querySelector('.font-mono')?.textContent).toBe(expected);
  });
});
