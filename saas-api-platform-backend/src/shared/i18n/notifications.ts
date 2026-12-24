import { Locale } from './locales';
import { MessageParams, t } from './translate';

/** In-app notifications that can be shown in the reader's language. */
export type NotificationKey =
  | 'subscribed'
  | 'plan_switched'
  | 'invoice_issued'
  | 'invoice_cancelled'
  | 'payment_received'
  | 'duplicate_payment'
  | 'payment_mismatch'
  | 'payment_review'
  | 'usage_alert'
  | 'alert_test'
  | 'ticket_opened'
  | 'ticket_customer_reply'
  | 'ticket_reply'
  | 'ticket_in_progress'
  | 'ticket_waiting'
  | 'ticket_resolved'
  | 'ticket_closed'
  | 'ticket_reopened'
  | 'ownership_received'
  | 'org_suspended'
  | 'org_resumed'
  | 'webhook_failed';

/** The console page each notification is about: the bell and the email open it. */
const PAGES: Record<NotificationKey, string> = {
  subscribed: '/marketplace',
  plan_switched: '/marketplace',
  invoice_issued: '/invoices',
  invoice_cancelled: '/invoices',
  payment_received: '/invoices',
  duplicate_payment: '/invoices',
  payment_mismatch: '/invoices',
  payment_review: '/admin/billing',
  usage_alert: '/alerts',
  alert_test: '/alerts',
  ticket_opened: '/support-tickets',
  ticket_customer_reply: '/support-tickets',
  ticket_reply: '/support-tickets',
  ticket_in_progress: '/support-tickets',
  ticket_waiting: '/support-tickets',
  ticket_resolved: '/support-tickets',
  ticket_closed: '/support-tickets',
  ticket_reopened: '/support-tickets',
  ownership_received: '/teams',
  org_suspended: '/support-tickets',
  org_resumed: '/dashboard',
  webhook_failed: '/webhooks',
};

/** Shown in the console only. Every other notification is also emailed. */
const NOT_EMAILED = new Set<string>([
  'subscribed',
  'plan_switched',
  'alert_test',
  'ticket_in_progress',
  'ticket_reopened',
] satisfies NotificationKey[]);

export function notificationPage(key: string | null): string | null {
  return key && Object.keys(PAGES).includes(key) ? PAGES[key as NotificationKey] : null;
}

export function isEmailed(key: string | null): boolean {
  return notificationPage(key) !== null && !NOT_EMAILED.has(key!);
}

/**
 * Fields for `prisma.notification.create`: the key and parameters, plus a
 * title and text in the current language for clients that ignore the key.
 * If it is one of those that are emailed, the email is due at once.
 */
export function notificationContent(key: NotificationKey, params: MessageParams) {
  return {
    messageKey: key,
    params,
    title: t(`notification.${key}.title`, params),
    content: t(`notification.${key}.content`, params),
    emailNextAt: isEmailed(key) ? new Date() : null,
  };
}

interface StoredNotification {
  messageKey: string | null;
  params: unknown;
  title: string;
  content: string;
}

/** Re-renders a stored notification in `locale`, by default that of the current request. */
export function localizeNotification<T extends StoredNotification>(item: T, locale?: Locale): T {
  if (!item.messageKey) return item;
  const key = item.messageKey as NotificationKey;
  const params = (item.params ?? {}) as MessageParams;
  return {
    ...item,
    title: t(`notification.${key}.title`, params, locale),
    content: t(`notification.${key}.content`, params, locale),
  };
}
