/** Events the platform publishes to webhook endpoints. */
export const WEBHOOK_EVENTS = [
  'invoice.issued',
  'invoice.paid',
  'invoice.cancelled',
  'subscription.created',
  'subscription.cancelled',
  'usage.alert',
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/** `*`, or a comma-separated list of known events. */
const EVENT = WEBHOOK_EVENTS.map((event) => event.replace('.', '\\.')).join('|');
export const EVENT_LIST_PATTERN = new RegExp(`^(\\*|(${EVENT})(,(${EVENT}))*)$`);

const items = (events: string) => events.split(',').map((item) => item.trim());

/** "a, b,a" as people type it, in the form that is stored: "a,b". */
export function normalizeEvents(events: string): string {
  return [...new Set(items(events))].join(',');
}

export function subscribesTo(events: string, event: WebhookEvent): boolean {
  return items(events).some((item) => item === event || item === '*');
}

const MINUTE = 60_000;
/**
 * Waits after each failed attempt: 8 attempts in about 21 hours, so that a receiver
 * that is down for a night still gets its events. Then the event waits for a person.
 */
const RETRY_DELAYS_MS = [
  10_000,
  MINUTE,
  5 * MINUTE,
  30 * MINUTE,
  120 * MINUTE,
  360 * MINUTE,
  720 * MINUTE,
];
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

/** Milliseconds until the next attempt, or null when `attempts` were enough. */
export function retryDelay(attempts: number): number | null {
  return RETRY_DELAYS_MS[attempts - 1] ?? null;
}
