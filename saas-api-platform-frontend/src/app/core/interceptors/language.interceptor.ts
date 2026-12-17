import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { TranslationService } from '../services/translation.service';

/** API messages and errors come back in the language the console shows. */
export const languageInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.headers.has('Accept-Language')) return next(req);
  const lang = inject(TranslationService).currentLang();
  return next(req.clone({ setHeaders: { 'Accept-Language': lang } }));
};
