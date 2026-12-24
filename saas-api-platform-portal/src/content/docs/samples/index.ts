import callGateway from './call-gateway.mjs?raw';
import verifyWebhook from './verify-webhook.mjs?raw';

/** Source of the sample files, shown on the pages. The tests run the same files. */
export const CALL_GATEWAY_SAMPLE = callGateway.trim();
export const VERIFY_WEBHOOK_SAMPLE = verifyWebhook.trim();

export const WEBHOOK_REQUEST_SAMPLE = `POST /webhooks/saas HTTP/1.1
Content-Type: application/json
User-Agent: saas-api-platform-webhooks/1.0
X-Webhook-Event: invoice.paid
X-Webhook-Signature: t=1798012800,v1=5f0c…

{
  "id": "0d5c7d0e-8a7e-4a5c-9b0b-3f0f4c0c8f11",
  "type": "invoice.paid",
  "createdAt": "2026-12-23T08:00:00.000Z",
  "data": {
    "invoiceId": "6a1f0c1e-2f7b-4b8e-8f43-7d1f7c2f9a10",
    "invoiceNumber": "INV-2026-8012800417",
    "amountUsd": 59.95,
    "paidVnd": 1525728,
    "transactionReference": "FT…"
  }
}`;

/** The gateway's answer to a call over the limit; `detail` is in the caller's language. */
export const problemSample = (detail: string) => `HTTP/1.1 429 Too Many Requests
Content-Type: application/problem+json
Retry-After: 1
X-RateLimit-Limit: 60
X-RateLimit-Remaining: 0
X-Request-Id: req_5f0c…

{
  "type": "about:blank",
  "title": "Too Many Requests",
  "status": 429,
  "detail": "${detail}",
  "code": "RATE_LIMITED",
  "instance": "/gw/acme/fx-rates/rates",
  "correlationId": "5f0c…",
  "timestamp": "2026-12-16T08:00:00.000Z"
}`;
