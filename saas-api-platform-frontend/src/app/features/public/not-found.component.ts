import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LanguagePickerComponent } from '../../core/components/language-picker.component';
import { AuthService } from '../../core/services/auth.service';
import { TranslationService } from '../../core/services/translation.service';

/** An address the console does not have: says so, instead of opening another page. */
@Component({
  selector: 'app-not-found',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, LanguagePickerComponent],
  template: `
    <main class="min-h-dvh flex flex-col items-center justify-center gap-5 p-6 text-center">
      <p class="font-mono text-sm text-brand-400">404</p>
      <h1 class="text-2xl font-bold text-white">{{ i18n.t('notfound.title') }}</h1>
      <p class="max-w-md text-sm text-slate-400">
        {{ i18n.t('notfound.text') }}
        <span class="block mt-2 font-mono text-xs text-slate-500 break-all">{{ address }}</span>
      </p>
      <a
        [routerLink]="signedIn() ? '/dashboard' : '/login'"
        class="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-sm font-semibold"
      >
        {{ i18n.t(signedIn() ? 'notfound.dashboard' : 'notfound.login') }}
      </a>
      <app-language-picker />
    </main>
  `,
})
export class NotFoundComponent {
  protected readonly i18n = inject(TranslationService);
  protected readonly signedIn = inject(AuthService).isAuthenticated;
  protected readonly address = inject(Router).url;
}
