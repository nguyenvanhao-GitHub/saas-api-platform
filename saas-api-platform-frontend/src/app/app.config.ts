import {
  provideAppInitializer,
  ApplicationConfig,
  inject,
  provideZoneChangeDetection,
} from '@angular/core';
import {
  NavigationError,
  provideRouter,
  TitleStrategy,
  withComponentInputBinding,
  withNavigationErrorHandler,
  withViewTransitions,
} from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { jwtInterceptor } from './core/interceptors/jwt.interceptor';
import { correlationIdInterceptor } from './core/interceptors/correlation-id.interceptor';
import { languageInterceptor } from './core/interceptors/language.interceptor';
import { AuthService } from './core/services/auth.service';
import { PageTitleStrategy } from './core/services/page-title.strategy';
import { ToastService } from './core/services/toast.service';
import { TranslationService } from './core/services/translation.service';
import { reloadStalePage } from './core/utils/stale-page';

/** A page that cannot be opened must not look like a click that did nothing. */
function onNavigationError({ error, url }: NavigationError): void {
  if (reloadStalePage(error, url)) return;
  console.error(error);
  inject(ToastService).error(inject(TranslationService).t('common.page_failed'));
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withViewTransitions(),
      withNavigationErrorHandler(onNavigationError),
    ),
    { provide: TitleStrategy, useExisting: PageTitleStrategy },
    provideHttpClient(
      withInterceptors([correlationIdInterceptor, languageInterceptor, jwtInterceptor]),
    ),
    // The access token is kept in memory only, so after a page reload the
    // session is rebuilt from the httpOnly refresh cookie before routing starts.
    provideAppInitializer(() => inject(AuthService).restoreSession()),
    // Texts of the stored language are loaded before the first render.
    provideAppInitializer(() => inject(TranslationService).init()),
  ],
};
