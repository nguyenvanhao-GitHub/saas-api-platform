import { createHmac, timingSafeEqual } from 'node:crypto';

const TOLERANCE_SECONDS = 5 * 60;

// rawBody: the bytes or text exactly as received, before JSON.parse.
// signature: the X-Webhook-Signature header. secret: whsec_…, all of it.
export function verifyWebhook(rawBody, signature, secret) {
  const [, timestamp, received] = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(signature ?? '') ?? [];
  if (!timestamp) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > TOLERANCE_SECONDS) return false;

  const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(received, 'hex'));
}
