import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { catchError, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { keepReturnUrl, returnUrl } from '../../core/guards/auth.guard';
import { OAuthProvider } from '../../core/models';
import { AuthService } from '../../core/services/auth.service';
import { TranslationService } from '../../core/services/translation.service';

const NAMES: Record<OAuthProvider, string> = { github: 'GitHub', google: 'Google' };

/** "Continue with GitHub / Google": only those set up on the server, and nothing without any. */
@Component({
  selector: 'app-oauth-buttons',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (providers().length) {
      <p class="access-or">
        <span>{{ i18n.t('auth.or') }}</span>
      </p>
      <div class="access-providers">
        @for (provider of providers(); track provider) {
          <a [href]="address(provider)" (click)="leave()" [attr.data-testid]="'oauth-' + provider">
            @if (provider === 'github') {
              <svg
                width="18"
                height="18"
                viewBox="0 0 16 16"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"
                />
              </svg>
            } @else {
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615Z"
                />
                <path
                  fill="#34A853"
                  d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A9 9 0 0 0 9 18Z"
                />
                <path
                  fill="#FBBC05"
                  d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A9 9 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"
                />
                <path
                  fill="#EA4335"
                  d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A9 9 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
                />
              </svg>
            }
            {{ i18n.t('auth.continue_with', { provider: names[provider] }) }}
          </a>
        }
      </div>
    }
  `,
})
export class OAuthButtonsComponent {
  protected readonly i18n = inject(TranslationService);
  private readonly route = inject(ActivatedRoute);
  protected readonly names = NAMES;
  /** The form above works without them, so a failure only leaves them out. */
  protected readonly providers = toSignal(
    inject(AuthService)
      .oauthProviders()
      .pipe(catchError(() => of<OAuthProvider[]>([]))),
    { initialValue: [] },
  );

  protected address(provider: OAuthProvider): string {
    return `${environment.apiBaseUrl}/auth/oauth/${provider}`;
  }

  /** The browser comes back to the plain login page. */
  protected leave(): void {
    keepReturnUrl(returnUrl(this.route.snapshot));
  }
}
