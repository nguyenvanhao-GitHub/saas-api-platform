import { AsyncLocalStorage } from 'async_hooks';

export interface RequestContextStore {
  correlationId: string;
  clientIp: string;
  locale: 'vi' | 'en';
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
  getLocale(): 'vi' | 'en' {
    return storage.getStore()?.locale || 'vi';
  },
  setUser(userId: string, userEmail: string): void {
    const store = storage.getStore();
    if (store) {
      store.userId = userId;
      store.userEmail = userEmail;
    }
  },
};
