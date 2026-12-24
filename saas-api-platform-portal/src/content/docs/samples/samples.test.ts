// @vitest-environment node
import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callGateway } from './call-gateway.mjs';
import { CALL_GATEWAY_SAMPLE, VERIFY_WEBHOOK_SAMPLE } from './index';
import { verifyWebhook } from './verify-webhook.mjs';

const NOW = new Date('2026-12-23T08:00:00.000Z');

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('shows the files that are tested here', () => {
  expect(CALL_GATEWAY_SAMPLE).toContain('export async function callGateway(');
  expect(VERIFY_WEBHOOK_SAMPLE).toContain('export function verifyWebhook(');
});

describe('verifyWebhook', () => {
  const secret = 'whsec_test';
  const body = JSON.stringify({ id: '1', type: 'invoice.paid', data: { city: 'Đà Nẵng' } });
  const now = NOW.getTime() / 1000;

  /** Signs like signWebhook() in the backend's webhook-dispatcher.ts. */
  function sign(text: string, key: string, timestamp: number) {
    const digest = createHmac('sha256', key).update(`${timestamp}.${text}`).digest('hex');
    return `t=${timestamp},v1=${digest}`;
  }

  it('accepts what the platform signed, as text or as bytes', () => {
    expect(verifyWebhook(body, sign(body, secret, now), secret)).toBe(true);
    expect(verifyWebhook(Buffer.from(body), sign(body, secret, now - 60), secret)).toBe(true);
  });

  it('refuses a signature made with another secret', () => {
    expect(verifyWebhook(body, sign(body, 'whsec_other', now), secret)).toBe(false);
  });

  it('refuses a body that was changed on the way', () => {
    const changed = body.replace('invoice.paid', 'invoice.issued');
    expect(verifyWebhook(changed, sign(body, secret, now), secret)).toBe(false);
  });

  it('refuses a request older than 5 minutes, even with a valid signature', () => {
    expect(verifyWebhook(body, sign(body, secret, now - 299), secret)).toBe(true);
    expect(verifyWebhook(body, sign(body, secret, now - 301), secret)).toBe(false);
  });

  it.each([undefined, null, '', 'v1=abc', `t=${now},v1=short`])('refuses header %s', (value) => {
    expect(verifyWebhook(body, value, secret)).toBe(false);
  });
});

describe('callGateway', () => {
  const answers: Response[] = [];
  const sent: Request[] = [];

  beforeEach(() => {
    answers.length = 0;
    sent.length = 0;
    vi.stubEnv('SAAS_API_KEY', 'sk_live_test');
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      sent.push(new Request(url, init));
      return answers.shift();
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const answer = (status: number, retryAfter?: string) =>
    answers.push(
      new Response(null, { status, headers: retryAfter ? { 'Retry-After': retryAfter } : {} }),
    );

  it('keeps the headers of the caller, in whatever form they come', async () => {
    answer(200);
    await callGateway('http://gw.test/', { headers: new Headers({ Accept: 'text/csv' }) });
    expect(sent[0].headers.get('accept')).toBe('text/csv');
    expect(sent[0].headers.get('x-api-key')).toBe('sk_live_test');
  });

  it.each([429, 503])('waits as long as a %i asks for, then sends again', async (status) => {
    answer(status, '2');
    answer(200);
    const result = callGateway('http://gw.test/');
    await vi.advanceTimersByTimeAsync(1_900);
    expect(sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(200);
    expect((await result).status).toBe(200);
    expect(sent).toHaveLength(2);
  });

  it('does not guess when there is no number to wait for', async () => {
    answer(503);
    expect((await callGateway('http://gw.test/')).status).toBe(503);
    answer(429, 'Wed, 23 Dec 2026 08:00:05 GMT');
    expect((await callGateway('http://gw.test/')).status).toBe(429);
    expect(sent).toHaveLength(2);
  });

  it('gives up after three more attempts', async () => {
    for (let i = 0; i < 4; i++) answer(429, '1');
    const result = callGateway('http://gw.test/');
    await vi.advanceTimersByTimeAsync(3_000);
    expect((await result).status).toBe(429);
    expect(sent).toHaveLength(4);
  });
});
