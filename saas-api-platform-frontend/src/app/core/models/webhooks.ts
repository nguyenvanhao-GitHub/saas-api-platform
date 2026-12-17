import { Schemas } from '../api';

export type WebhookEndpoint = Schemas['WebhookEndpointResponse'];
/** Returned when an endpoint is created or its secret rotated. */
export type WebhookWithSecret = Schemas['WebhookWithSecretResponse'];
export type WebhookDeliveryLog = Schemas['WebhookDeliveryLogResponse'];
