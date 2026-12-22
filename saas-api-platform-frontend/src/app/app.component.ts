import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ConfirmDialogComponent } from './core/components/confirm-dialog.component';
import { ToastContainerComponent } from './core/components/toast-container.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, ConfirmDialogComponent, ToastContainerComponent],
  template: `
    <app-toast-container />
    <router-outlet></router-outlet>
    <app-confirm-dialog />
  `,
})
export class AppComponent {
  title = 'saas-api-platform-frontend';
}
