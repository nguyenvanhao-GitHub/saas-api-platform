import { Directive, effect, inject, input, TemplateRef, ViewContainerRef } from '@angular/core';
import { AuthService } from '../services/auth.service';

/**
 * Structural directive that renders its content only when the current member
 * holds a permission in the active organization:
 *
 *   <button *appHasPermission="'apikey:write'">Revoke</button>
 *
 * Re-evaluates automatically (signals) when the user switches organization.
 */
@Directive({ selector: '[appHasPermission]', standalone: true })
export class HasPermissionDirective {
  private readonly auth = inject(AuthService);
  private readonly template = inject(TemplateRef<unknown>);
  private readonly container = inject(ViewContainerRef);

  readonly appHasPermission = input.required<string>();
  private rendered = false;

  constructor() {
    effect(() => {
      const allowed = this.auth.can(this.appHasPermission());
      if (allowed && !this.rendered) {
        this.container.createEmbeddedView(this.template);
        this.rendered = true;
      } else if (!allowed && this.rendered) {
        this.container.clear();
        this.rendered = false;
      }
    });
  }
}
