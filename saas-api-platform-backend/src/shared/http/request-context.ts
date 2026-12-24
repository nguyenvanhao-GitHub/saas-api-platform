import { AsyncLocalStorage } from 'async_hooks';
import { DEFAULT_LOCALE, Locale } from '../i18n/locales';

export interface RequestContextStore {
  correlationId: string;
  clientIp: string;
  userAgent?: string;
  locale: Locale;
  userId?: string;
  userEmail?: string;
}

const storage = new AsyncLocalStorage<RequestContextStore>();

export const RequestContext = {
  run<T>(store: RequestContextStore, callback: () => T): T {
    return storage.run(store, callback);
  },
  get(): RequestContextStore | undefined {
    return storage.getStore();
  },
  getCorrelationId(): string | undefined {
    return storage.getStore()?.correlationId;
  },
  getLocale(): Locale {
    return storage.getStore()?.locale ?? DEFAULT_LOCALE;
  },
  setUser(userId: string, userEmail: string): void {
    const store = storage.getStore();
    if (store) {
      store.userId = userId;
      store.userEmail = userEmail;
    }
  },
};
