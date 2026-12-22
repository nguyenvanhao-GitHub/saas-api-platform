import {
  provideAppInitializer,
  ApplicationConfig,
  inject,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideRouter, withComponentInputBinding, withViewTransitions } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { jwtInterceptor } from './core/interceptors/jwt.interceptor';
import { correlationIdInterceptor } from './core/interceptors/correlation-id.interceptor';
import { languageInterceptor } from './core/interceptors/language.interceptor';
import { AuthService } from './core/services/auth.service';
import { TranslationService } from './core/services/translation.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withComponentInputBinding(), withViewTransitions()),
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
