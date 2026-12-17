/** Events the platform publishes to webhook endpoints. */
export const WEBHOOK_EVENTS = ['invoice.paid', 'subscription.created'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/** `*`, or a comma-separated list of known events. */
const EVENT = WEBHOOK_EVENTS.map((event) => event.replace('.', '\\.')).join('|');
export const EVENT_LIST_PATTERN = new RegExp(`^(\\*|(${EVENT})(,(${EVENT}))*)$`);

export function subscribesTo(events: string, event: WebhookEvent): boolean {
  return events
    .split(',')
    .map((item) => item.trim())
    .some((item) => item === event || item === '*');
}
