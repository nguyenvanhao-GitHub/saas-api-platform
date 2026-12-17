import { MessageParams, t } from './translate';

/** In-app notifications that can be shown in the reader's language. */
export type NotificationKey =
  | 'subscribed'
  | 'invoice_issued'
  | 'payment_received'
  | 'duplicate_payment'
  | 'usage_alert'
  | 'alert_test';

/**
 * Fields for `prisma.notification.create`: the key and parameters, plus a
 * title and text in the current language for clients that ignore the key.
 */
export function notificationContent(key: NotificationKey, params: MessageParams) {
  return {
    messageKey: key,
    params,
    title: t(`notification.${key}.title`, params),
    content: t(`notification.${key}.content`, params),
  };
}

interface StoredNotification {
  messageKey: string | null;
  params: unknown;
  title: string;
  content: string;
}

/** Re-renders a stored notification in the language of the current request. */
export function localizeNotification<T extends StoredNotification>(item: T): T {
  if (!item.messageKey) return item;
  const key = item.messageKey as NotificationKey;
  const params = (item.params ?? {}) as MessageParams;
  return {
    ...item,
    title: t(`notification.${key}.title`, params),
    content: t(`notification.${key}.content`, params),
  };
}
