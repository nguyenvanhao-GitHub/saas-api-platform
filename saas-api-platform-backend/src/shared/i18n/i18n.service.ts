import { Injectable } from '@nestjs/common';
import { Locale } from './locales';
import { MessageKey, MessageParams, t } from './translate';

/** Injectable wrapper around `t` for classes that prefer constructor injection. */
@Injectable()
export class I18nService {
  t(key: MessageKey, params?: MessageParams, locale?: Locale): string {
    return t(key, params, locale);
  }
}
