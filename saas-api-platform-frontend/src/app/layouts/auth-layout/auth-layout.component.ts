import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { LanguagePickerComponent } from '../../core/components/language-picker.component';
import { TranslationService } from '../../core/services/translation.service';

@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, LanguagePickerComponent],
  template: `
    <div class="access-shell">
      <div class="access-page">
        <header class="access-bar">
          <a class="access-brand" routerLink="/login">
            <span class="access-mark"
              ><svg viewBox="0 0 32 32" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M17.9 2.8 4.6 17a1.6 1.6 0 0 0 1.2 2.7h8.1l-1.6 9 14-15a1.5 1.5 0 0 0-1.1-2.5h-8.7z"
                /></svg
            ></span>
            <span>{{ i18n.t('app.title') }}</span>
          </a>
          <div class="access-tools">
            <a routerLink="/status" class="access-status"
              ><span></span>{{ i18n.t('access.status') }}</a
            >
            <app-language-picker />
          </div>
        </header>
        <main class="access-main">
          <section class="access-intro">
            <div class="access-eyebrow"><span></span> API GATEWAY</div>
            <h1>
              {{ i18n.t('access.heading') }} <br /><span>{{ i18n.t('access.accent') }}</span>
            </h1>
            <p>{{ i18n.t('access.subtitle') }}</p>
            <img
              class="access-diagram"
              width="608"
              height="324"
              src="/gateway-network.svg"
              alt=""
            />
          </section>
          <section class="access-card">
            <router-outlet />
          </section>
        </main>
      </div>
    </div>
  `,
})
export class AuthLayoutComponent {
  public i18n = inject(TranslationService);
}
