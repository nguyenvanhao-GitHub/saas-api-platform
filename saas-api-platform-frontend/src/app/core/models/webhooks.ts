import { Schemas } from '../api';

export type WebhookEndpoint = Schemas['WebhookListItemResponse'];
/** Returned when an endpoint is created or its secret rotated. */
export type WebhookWithSecret = Schemas['WebhookWithSecretResponse'];
export type UpdateWebhookDto = Schemas['UpdateWebhookDto'];
export type WebhookDeliveryLog = Schemas['WebhookDeliveryLogResponse'];
/** An event that every attempt failed to deliver. */
export type FailedDelivery = Schemas['FailedDeliveryResponse'];

/** Every event the platform sends, see webhook-events.ts in the backend. */
export const WEBHOOK_EVENTS = [
  'invoice.issued',
  'invoice.paid',
  'invoice.cancelled',
  'subscription.created',
  'subscription.cancelled',
  'usage.alert',
] as const;
