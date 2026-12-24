import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { BrandComponent } from '../../core/components/brand.component';
import { IconComponent, IconName } from '../../core/components/icon.component';
import { LanguagePickerComponent } from '../../core/components/language-picker.component';
import { TranslationService } from '../../core/services/translation.service';

/** What the product does; `access.<name>` is the title and `access.<name>_text` the line below it. */
const FEATURES: { name: string; icon: IconName }[] = [
  { name: 'feature_gateway', icon: 'server' },
  { name: 'feature_keys', icon: 'key' },
  { name: 'feature_monitoring', icon: 'trend' },
  { name: 'feature_billing', icon: 'document' },
];

/** Sign-in pages: the product on the left, the form on the right. Phones show only the form. */
@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [BrandComponent, IconComponent, LanguagePickerComponent, RouterLink, RouterOutlet],
  template: `
    <div class="access-shell">
      <aside class="access-intro">
        <a routerLink="/login" class="access-logo"><app-brand /></a>
        <h2>
          {{ i18n.t('access.heading') }}<br />
          {{ i18n.t('access.accent') }}
        </h2>
        <p>{{ i18n.t('access.subtitle') }}</p>
        <ul>
          @for (feature of features; track feature.name) {
            <li>
              <span class="access-feature-icon"
                ><app-icon [name]="feature.icon" class="w-5 h-5"
              /></span>
              <div>
                <strong>{{ i18n.t('access.' + feature.name) }}</strong>
                <span>{{ i18n.t('access.' + feature.name + '_text') }}</span>
              </div>
            </li>
          }
        </ul>
        <a routerLink="/status" class="access-status">
          <app-icon name="shield" class="w-4 h-4" />{{ i18n.t('access.status') }}
        </a>
      </aside>
      <main class="access-main">
        <app-language-picker class="access-language" />
        <div class="access-card">
          <a routerLink="/login" class="access-phone-logo"><app-brand /></a>
          <router-outlet />
        </div>
      </main>
    </div>
  `,
})
export class AuthLayoutComponent {
  protected readonly i18n = inject(TranslationService);
  protected readonly features = FEATURES;
}
