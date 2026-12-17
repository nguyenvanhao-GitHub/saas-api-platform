import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LanguagePickerComponent } from '../../core/components/language-picker.component';
import { TranslationService } from '../../core/services/translation.service';

@Component({
  selector: 'app-auth-layout',
  standalone: true,
  imports: [RouterOutlet, LanguagePickerComponent],
  template: `
    <!-- html/body never scroll (see styles.scss), so this layout is its own scroll container. -->
    <div class="h-full overflow-y-auto bg-slate-950">
      <div
        class="min-h-full flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden"
      >
        <!-- Top Right Language Switcher -->
        <div class="absolute top-6 right-6 z-20">
          <app-language-picker />
        </div>

        <!-- Background Ambient Glow -->
        <div
          class="absolute -top-40 -left-40 w-96 h-96 bg-brand-500/20 rounded-full blur-3xl pointer-events-none"
        ></div>
        <div
          class="absolute -bottom-40 -right-40 w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none"
        ></div>

        <div class="sm:mx-auto sm:w-full sm:max-w-md text-center z-10">
          <div
            class="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-600 text-white shadow-xl shadow-brand-500/30 mb-4"
          >
            <svg class="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                stroke-linecap="round"
                stroke-linejoin="round"
                stroke-width="2"
                d="M13 10V3L4 14h7v7l9-11h-7z"
              />
            </svg>
          </div>
          <h2 class="text-3xl font-extrabold tracking-tight text-white">
            {{ i18n.t('app.title') }}
          </h2>
          <p class="mt-2 text-sm text-slate-400">{{ i18n.t('app.subtitle') }}</p>
        </div>

        <div class="mt-8 sm:mx-auto sm:w-full sm:max-w-md z-10 px-4 sm:px-0">
          <div
            class="glass-panel py-8 px-6 shadow-2xl rounded-2xl sm:px-10 border border-slate-800"
          >
            <router-outlet></router-outlet>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class AuthLayoutComponent {
  public i18n = inject(TranslationService);
}
