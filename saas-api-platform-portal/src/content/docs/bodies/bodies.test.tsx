import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type Locale, LOCALES } from '@/i18n/locales';
import { DOC_SLUGS, type DocSlug } from '../index';
import { CALL_GATEWAY_SAMPLE, VERIFY_WEBHOOK_SAMPLE } from '../samples';
import { DOC_BODIES } from './index';

function textOf(lang: Locale, slug: DocSlug): string {
  const Body = DOC_BODIES[lang][slug];
  const { container, unmount } = render(<Body />);
  const text = container.textContent ?? '';
  unmount();
  return text;
}

/** Every code the gateway answers with (proxy.service.ts, gateway-proxy.controller.ts). */
const GATEWAY_CODES = [
  'API_KEY_EXPIRED',
  'API_KEY_INVALID',
  'API_KEY_IP_NOT_ALLOWED',
  'API_KEY_MISSING',
  'API_KEY_SCOPE',
  'GATEWAY_ROUTE_NOT_FOUND',
  'INTERNAL_ERROR',
  'INVALID_PATH',
  'IP_BLOCKED',
  'ORGANIZATION_SUSPENDED',
  'PAYLOAD_TOO_LARGE',
  'PII_INSPECTION_REQUIRED',
  'RATE_LIMITED',
  'SERVICE_UNAVAILABLE',
  'UPSTREAM_BLOCKED',
  'UPSTREAM_CIRCUIT_OPEN',
  'UPSTREAM_RESPONSE_TOO_LARGE',
  'UPSTREAM_TIMEOUT',
  'UPSTREAM_UNAVAILABLE',
];

const WEBHOOK_EVENTS = [
  'invoice.issued',
  'invoice.paid',
  'invoice.cancelled',
  'subscription.created',
  'subscription.cancelled',
  'usage.alert',
  'webhook.ping',
];

describe('doc bodies', () => {
  it.each(LOCALES)('%s links only to docs in the same language', (lang) => {
    for (const slug of DOC_SLUGS) {
      const Body = DOC_BODIES[lang][slug];
      const { container, unmount } = render(<Body />);
      expect(container.textContent?.length, slug).toBeGreaterThan(200);
      const internal = [...container.querySelectorAll('a')]
        .map((a) => a.getAttribute('href') ?? '')
        .filter((href) => href.startsWith('/'));
      for (const href of internal) expect(href, slug).toMatch(new RegExp(`^/${lang}/docs/`));
      unmount();
    }
  });

  it.each(LOCALES)('%s explains every error code of the gateway', (lang) => {
    const text = textOf(lang, 'errors') + textOf(lang, 'authentication');
    for (const code of GATEWAY_CODES) expect(text, code).toContain(code);
  });

  it.each(LOCALES)('%s says in which language errors come and what to report', (lang) => {
    const text = textOf(lang, 'errors');
    expect(text).toContain('Accept-Language');
    expect(text).toContain('X-Request-Id');
    expect(text).toContain('RFC 9457');
  });

  it.each(LOCALES)('%s names the default limits, the plan and the tested retry sample', (lang) => {
    const text = textOf(lang, 'rate-limits');
    // Defaults of a new key and a new API.
    expect(text).toMatch(/\b60\b/);
    expect(text).toMatch(/\b600\b/);
    expect(text).toContain(lang === 'vi' ? '1.000' : '1,000');
    expect(text).toContain(CALL_GATEWAY_SAMPLE);
  });

  it.each(LOCALES)('%s lists the headers that keep a response out of the cache', (lang) => {
    const text = textOf(lang, 'caching-and-pii');
    for (const header of ['Authorization', 'Cookie', 'Range', 'Pragma', 'If-None-Match']) {
      expect(text, header).toContain(header);
    }
    for (const header of ['Set-Cookie', 'Cache-Control', 'Expires', 'Vary']) {
      expect(text, header).toContain(header);
    }
    expect(text).toContain('+84');
  });

  it.each(LOCALES)('%s documents every webhook event and the tested signature sample', (lang) => {
    const text = textOf(lang, 'webhooks');
    for (const event of WEBHOOK_EVENTS) expect(text, event).toContain(event);
    expect(text).toContain('X-Webhook-Signature');
    expect(text).toContain(VERIFY_WEBHOOK_SAMPLE);
  });
});
