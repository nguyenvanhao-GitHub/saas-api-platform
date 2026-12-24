import { Component, Input } from '@angular/core';

const paths = {
  mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm-2 3 9 6a2 2 0 0 0 2 0l9-6',
  lock: 'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM7 10V7a5 5 0 0 1 10 0v3m-5 4v3',
  eye: 'M2 12q10-15 20 0Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  hidden: 'M3 3l18 18M10 5a12 12 0 0 1 12 7l-3 4M6 6l-4 6c3 6 9 9 15 6m-8-8a4 4 0 0 0 5 5',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  user: 'M7.5 8a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM4 21v-1a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v1',
  key: 'M13 5a6 6 0 1 1 2 9l-3 3h-2v2H8v2H3v-4l7-7a6 6 0 0 1 3-5ZM17 8h.1',
  check: 'M4 12l5 5L20 6',
};
@Component({
  selector: 'app-access-icon',
  standalone: true,
  template: `<svg
    aria-hidden="true"
    width="19"
    height="19"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path [attr.d]="paths[name]" />
  </svg>`,
})
export class AccessIconComponent {
  @Input({ required: true }) name!: keyof typeof paths;
  readonly paths = paths;
}
