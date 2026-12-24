import Link from 'next/link';
import { CodeBlock } from '@/components/code-block';
import { config, consoleLink } from '@/lib/config';
import type { DocBodies } from '../index';
import {
  CALL_GATEWAY_SAMPLE,
  problemSample,
  VERIFY_WEBHOOK_SAMPLE,
  WEBHOOK_REQUEST_SAMPLE,
} from '../samples';

const gw = (path: string) => `${config.gatewayOrigin}/gw/acme${path}`;

function GettingStarted() {
  return (
    <>
      <p>
        The gateway sits between your customers and your backend. You register your backend once,
        hand out API keys, and every request goes to an address like:
      </p>
      <CodeBlock code={`${config.gatewayOrigin}/gw/{organization}/{api}/{path}`} />
      <h2>1. Create an organization</h2>
      <p>
        <a href={consoleLink('register', 'en')}>Sign up</a> in the console. Every account comes with
        an organization; its slug is the first segment after <code>/gw/</code>. You can invite
        colleagues as Owner, Admin, Developer, Support or Viewer.
      </p>
      <h2>2. Register an upstream API</h2>
      <p>
        In the console, open <strong>Upstream APIs</strong> → <strong>Add API</strong> and enter:
      </p>
      <ul>
        <li>
          A <strong>slug</strong>, for example <code>fx-rates</code>: the second segment of the
          gateway path.
        </li>
        <li>
          Your backend&apos;s <strong>base URL</strong>, for example{' '}
          <code>https://api.example.com/v1</code>. It must use <code>https://</code>; internal
          addresses (127.0.0.1, 10.x, 169.254.x…) are refused to prevent SSRF.
        </li>
        <li>
          The <strong>timeout</strong>, the <strong>GET cache lifetime</strong> and the{' '}
          <strong>requests per minute</strong> limit for this API.
        </li>
      </ul>
      <h2>3. Create an API key</h2>
      <p>
        Open <strong>API keys</strong> → <strong>Create key</strong>. Keys look like{' '}
        <code>sk_live_</code> + 32 characters and are <strong>shown only once</strong>: only a
        SHA-256 hash is stored, so nobody can see the key again. Keep it in an environment variable
        of the backend that calls the API, never in browser code.
      </p>
      <h2>4. Send your first request</h2>
      <CodeBlock
        label="Terminal"
        code={`curl -i ${gw('/fx-rates/rates')} \\
  -H "X-API-KEY: $SAAS_API_KEY"`}
      />
      <p>
        Everything after <code>/fx-rates</code> is appended to the base URL, query string included.
        The response adds <code>X-RateLimit-Limit</code>, <code>X-RateLimit-Remaining</code>,{' '}
        <code>X-Cache</code> and <code>X-Request-Id</code>. Your backend receives{' '}
        <code>X-Forwarded-For</code> (the client&apos;s real IP), the same <code>X-Request-Id</code>{' '}
        and <code>X-Gateway-Organization</code>. Cookies do not pass the gateway: the{' '}
        <code>X-API-KEY</code> and <code>Cookie</code> headers are not sent to your backend, and{' '}
        <code>Set-Cookie</code> is removed from its response.
      </p>
      <p>
        Next: read about <Link href="/en/docs/rate-limits">rate limits</Link> and{' '}
        <Link href="/en/docs/errors">error codes</Link> so your client handles refusals correctly.
      </p>
    </>
  );
}

function Authentication() {
  return (
    <>
      <p>
        Every request to the gateway needs an <code>X-API-KEY</code> header. A key belongs to one
        organization and only works with that organization&apos;s APIs.
      </p>
      <CodeBlock code={`X-API-KEY: sk_live_7Qh2...`} />
      <h2>What the gateway checks</h2>
      <ol>
        <li>The key has the right format and exists (its SHA-256 hash matches).</li>
        <li>
          The key is active and belongs to the organization in the path. A key of another
          organization is treated as unknown.
        </li>
        <li>The key has not expired, if you set an expiry date.</li>
        <li>
          The API being called is within the key&apos;s <strong>scope</strong>. A key without a
          scope can call every API of the organization.
        </li>
        <li>
          The client IP is in the key&apos;s <strong>IP allow list</strong> (CIDR, for example{' '}
          <code>203.0.113.0/24</code>), if there is one.
        </li>
      </ol>
      <h2>Authentication errors</h2>
      <table>
        <thead>
          <tr>
            <th>HTTP</th>
            <th>Code</th>
            <th>Cause</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_MISSING</code>
            </td>
            <td>No X-API-KEY header</td>
          </tr>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_INVALID</code>
            </td>
            <td>Wrong key, or a key that is revoked, paused or of another organization</td>
          </tr>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_EXPIRED</code>
            </td>
            <td>The key is past its expiry date</td>
          </tr>
          <tr>
            <td>403</td>
            <td>
              <code>API_KEY_SCOPE</code>
            </td>
            <td>The key may not call this API</td>
          </tr>
          <tr>
            <td>403</td>
            <td>
              <code>API_KEY_IP_NOT_ALLOWED</code>
            </td>
            <td>The client IP is not in the key&apos;s allow list</td>
          </tr>
        </tbody>
      </table>
      <h2>Good practice</h2>
      <ul>
        <li>
          One key per environment (staging, production), so revoking one affects nothing else.
        </li>
        <li>Limit the scope and IPs of server keys; revoke a key as soon as you suspect a leak.</li>
        <li>Never call the gateway from a browser: the key would be visible in the page source.</li>
      </ul>
    </>
  );
}

function RateLimits() {
  return (
    <>
      <p>
        Every request passes two limits. Both are token buckets that run atomically in Redis, so
        they hold even when many requests arrive at once.
      </p>
      <ul>
        <li>
          <strong>Key and API.</strong> Each (API key, API) pair may send as many requests per
          minute as the stricter of the key&apos;s limit and the API&apos;s limit allows. A new key
          starts at 60 requests per minute and a new API at 600; you can change both in the console.
        </li>
        <li>
          <strong>Plan.</strong> The plan&apos;s requests per minute count all keys and all APIs of
          the organization together. Without a plan there is no such limit.
        </li>
      </ul>
      <p>
        So a plan with 600 requests per minute does not raise the 60 of a new key: give each key the
        limit its client needs.
      </p>
      <h2>Rate limit headers</h2>
      <p>
        Once the key is accepted, every answer carries the two <code>X-RateLimit</code> headers,
        errors included. They describe the limit that has the fewest requests left, which can be the
        plan&apos;s. Answers with 401, 403 or 404, <code>INTERNAL_ERROR</code> and{' '}
        <code>SERVICE_UNAVAILABLE</code> do not have them, so do not read a missing header as 0.
      </p>
      <table>
        <thead>
          <tr>
            <th>Header</th>
            <th>Meaning</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>X-RateLimit-Limit</code>
            </td>
            <td>Maximum requests per minute</td>
          </tr>
          <tr>
            <td>
              <code>X-RateLimit-Remaining</code>
            </td>
            <td>Requests left right now</td>
          </tr>
          <tr>
            <td>
              <code>Retry-After</code>
            </td>
            <td>
              Only with <code>RATE_LIMITED</code> and <code>UPSTREAM_CIRCUIT_OPEN</code>: seconds to
              wait
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        Tokens refill steadily rather than resetting at the start of each minute, so clients should
        wait exactly <code>Retry-After</code> instead of waiting for the next minute.
      </p>
      <h2>Handling 429 and 503 in the client</h2>
      <p>
        The gateway refuses with <code>RATE_LIMITED</code> and <code>UPSTREAM_CIRCUIT_OPEN</code>{' '}
        before it calls your backend, so even a <code>POST</code> can be sent again.
      </p>
      <CodeBlock label="Node.js 20+" code={CALL_GATEWAY_SAMPLE} />
      <h2>What is billed</h2>
      <p>
        Only calls that were answered with 2xx and delivered in full are billed, answers from the
        cache included. Refused and failed calls are free. Metered and tiered plans include 1,000
        calls a month; fixed plans include every call. Months follow UTC.
      </p>
    </>
  );
}

function CachingAndPii() {
  return (
    <>
      <h2>GET response caching</h2>
      <p>
        When an API has a cache lifetime above 0, the gateway stores <code>200</code> responses to{' '}
        <code>GET</code> requests in Redis. A stored response answers requests of every key of the
        organization that have the same path, query string and headers. Headers that do not change
        the content, such as <code>User-Agent</code>, are not compared.
      </p>
      <table>
        <thead>
          <tr>
            <th>X-Cache</th>
            <th>Meaning</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>HIT</code>
            </td>
            <td>Served from the cache; your backend did not receive the request</td>
          </tr>
          <tr>
            <td>
              <code>MISS</code>
            </td>
            <td>Your backend was called and the response cached for next time</td>
          </tr>
          <tr>
            <td>
              <code>BYPASS</code>
            </td>
            <td>Your backend was called and nothing was cached, for one of the reasons below</td>
          </tr>
        </tbody>
      </table>
      <p>A response is not cached when:</p>
      <ul>
        <li>caching is off for the API, or the method is not GET;</li>
        <li>
          the request carries <code>Authorization</code>, <code>Cookie</code>, <code>Range</code>,{' '}
          <code>Cache-Control</code>, <code>Pragma</code> or a condition such as{' '}
          <code>If-None-Match</code>;
        </li>
        <li>
          your backend sends <code>Set-Cookie</code>, <code>Cache-Control</code>,{' '}
          <code>Expires</code>, or a <code>Vary</code> with anything but <code>Accept</code>,{' '}
          <code>Accept-Language</code> and <code>Accept-Encoding</code>;
        </li>
        <li>
          the response is not a <code>200</code>, is compressed, is larger than 1 MB, or is not
          JSON, text or XML.
        </li>
      </ul>
      <p>
        Requests served from the cache count towards the rate limits and are billed like any other
        successful call. Changes to an API&apos;s settings apply at once; responses already cached
        expire after the configured lifetime.
      </p>
      <h2>Personal data (PII) masking</h2>
      <p>
        Create an <strong>endpoint policy</strong> for an API and turn on PII masking. The gateway
        masks data in the response before it goes to the client:
      </p>
      <table>
        <thead>
          <tr>
            <th>Type</th>
            <th>Before</th>
            <th>After</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Email</td>
            <td>
              <code>nguyenvanan@gmail.com</code>
            </td>
            <td>
              <code>ng***@gmail.com</code>
            </td>
          </tr>
          <tr>
            <td>Vietnamese phone number</td>
            <td>
              <code>0912345678</code>, also with <code>+84</code>
            </td>
            <td>
              <code>0912****78</code>
            </td>
          </tr>
          <tr>
            <td>Card number (13–19 digits)</td>
            <td>
              <code>4111 1111 1111 1111</code>
            </td>
            <td>
              <code>****-****-****-1111</code>
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        Fields with a sensitive name, such as <code>password</code>, <code>token</code> or{' '}
        <code>address</code>, become <code>***</code>. When such a field holds an object or a list,
        every value inside it is hidden. Only JSON and plain text up to 1 MB can be masked. Any
        other response is refused with <code>PII_INSPECTION_REQUIRED</code>, also an error page in
        HTML that your backend sends.
      </p>
      <h2>Policy patterns</h2>
      <ul>
        <li>
          <code>*</code> matches exactly one path segment: <code>/customers/*</code> matches{' '}
          <code>/customers/42</code>.
        </li>
        <li>
          <code>**</code> matches everything after it: <code>/customers/**</code> also matches{' '}
          <code>/customers/42/orders</code>.
        </li>
        <li>
          Method <code>*</code> applies to every method. When several policies match, the one with
          the narrowest path wins, then the one with a specific method.
        </li>
        <li>
          Upper and lower case are the same: <code>/Customers/42</code> also matches{' '}
          <code>/customers/*</code>.
        </li>
      </ul>
    </>
  );
}

const ERRORS: Array<[number, string, string]> = [
  [400, 'INVALID_PATH', 'The path contains `..` or invalid characters. Fix the URL in the client.'],
  [401, 'API_KEY_MISSING / INVALID / EXPIRED', 'See Authentication. Do not retry automatically.'],
  [403, 'IP_BLOCKED', 'The IP is blocked by the organization or platform firewall.'],
  [403, 'API_KEY_SCOPE / API_KEY_IP_NOT_ALLOWED', 'The key is not allowed for this API or IP.'],
  [
    403,
    'ORGANIZATION_SUSPENDED',
    'The platform suspended this organization. Its owner finds the reason in the console notifications.',
  ],
  [404, 'GATEWAY_ROUTE_NOT_FOUND', 'Wrong organization or API slug, or the API is paused.'],
  [413, 'PAYLOAD_TOO_LARGE', 'The request body is larger than 10 MB.'],
  [429, 'RATE_LIMITED', 'Wait for the Retry-After header, then send again.'],
  [
    500,
    'INTERNAL_ERROR',
    'The gateway itself failed, and your backend may already have handled the call. Repeat a GET freely, a POST only if your backend recognizes repeated requests.',
  ],
  [502, 'UPSTREAM_UNAVAILABLE', 'Could not connect to your backend. You may retry later.'],
  [502, 'PII_INSPECTION_REQUIRED', 'A response to mask is not valid JSON or plain text in UTF-8.'],
  [502, 'UPSTREAM_BLOCKED', 'Your backend points to a forbidden internal address.'],
  [502, 'UPSTREAM_RESPONSE_TOO_LARGE', 'A response to mask is over 1 MB.'],
  [
    503,
    'SERVICE_UNAVAILABLE',
    'The gateway cannot check the limits right now and did not call your backend. Try again after a few seconds.',
  ],
  [
    503,
    'UPSTREAM_CIRCUIT_OPEN',
    'Your backend keeps failing, so the gateway paused it. Wait for Retry-After.',
  ],
  [504, 'UPSTREAM_TIMEOUT', 'Your backend did not answer within the API timeout.'],
];

function Errors() {
  return (
    <>
      <p>
        Errors raised by the gateway follow{' '}
        <a href="https://www.rfc-editor.org/rfc/rfc9457">RFC 9457</a> (problem details, which
        replaces RFC 7807) with <code>Content-Type: application/problem+json</code>. Texts are in
        the language of your <code>Accept-Language</code> header (<code>vi</code>, <code>en</code>,{' '}
        <code>ja</code>, <code>ko</code> or <code>zh</code>), and in Vietnamese without it.
      </p>
      <p>
        Errors returned by your backend are passed on unchanged. The exception is an endpoint with
        PII masking, where a response that cannot be masked becomes{' '}
        <code>PII_INSPECTION_REQUIRED</code>.
      </p>
      <CodeBlock label="Accept-Language: en" code={problemSample('Rate limit exceeded')} />
      <p>
        Branch on the <code>code</code> field, not on the <code>detail</code> text. When you report
        an error, include the <code>X-Request-Id</code> header of the response: it finds the call in
        the console&apos;s traces.
      </p>
      <h2>Error codes</h2>
      <table>
        <thead>
          <tr>
            <th>HTTP</th>
            <th>Code</th>
            <th>Meaning and what to do</th>
          </tr>
        </thead>
        <tbody>
          {ERRORS.map(([status, code, meaning]) => (
            <tr key={code}>
              <td>{status}</td>
              <td>
                <code>{code}</code>
              </td>
              <td>{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Webhooks() {
  return (
    <>
      <p>
        A webhook tells your server that something happened in your organization, so you do not have
        to ask for it again and again. In the console, open <strong>Webhooks</strong>, enter an
        address that starts with <code>https://</code> and choose the events. The signing secret{' '}
        <code>whsec_…</code> is shown once: store it where your server can read it.
      </p>
      <h2>Events</h2>
      <table>
        <thead>
          <tr>
            <th>Event</th>
            <th>When</th>
            <th>Fields in data</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>invoice.issued</code>
            </td>
            <td>A monthly invoice was issued</td>
            <td>invoiceId, invoiceNumber, periodStart, periodEnd, amountUsd, amountVnd</td>
          </tr>
          <tr>
            <td>
              <code>invoice.paid</code>
            </td>
            <td>An invoice was paid</td>
            <td>invoiceId, invoiceNumber, amountUsd, paidVnd, transactionReference</td>
          </tr>
          <tr>
            <td>
              <code>invoice.cancelled</code>
            </td>
            <td>An unpaid invoice was cancelled</td>
            <td>invoiceId, invoiceNumber, reason</td>
          </tr>
          <tr>
            <td>
              <code>subscription.created</code>
            </td>
            <td>The organization bought a plan</td>
            <td>subscriptionId, productCode, planType</td>
          </tr>
          <tr>
            <td>
              <code>subscription.cancelled</code>
            </td>
            <td>A plan ended, also when another plan replaced it</td>
            <td>subscriptionId, productCode</td>
          </tr>
          <tr>
            <td>
              <code>usage.alert</code>
            </td>
            <td>Usage reached a threshold you set, once a month for each threshold</td>
            <td>percent, used, quota, threshold</td>
          </tr>
          <tr>
            <td>
              <code>webhook.ping</code>
            </td>
            <td>
              You pressed <strong>Send a test</strong>
            </td>
            <td>endpointId</td>
          </tr>
        </tbody>
      </table>
      <h2>The request</h2>
      <p>
        Every event is a <code>POST</code> with a JSON body. It is formatted here for reading; the
        real one is a single line. <code>createdAt</code> is the time of the event.
      </p>
      <CodeBlock label="invoice.paid" code={WEBHOOK_REQUEST_SAMPLE} />
      <h2>Verify the signature</h2>
      <p>
        Anyone can send a request to your address, so check <code>X-Webhook-Signature</code> before
        you trust a body. <code>t</code> is the time of sending in seconds, and <code>v1</code> is
        the HMAC-SHA256 of <code>t</code>, a dot and the raw body, with the whole secret as key.
      </p>
      <CodeBlock label="Node.js 20+" code={VERIFY_WEBHOOK_SAMPLE} />
      <p>
        Use the body exactly as it arrived. A body that was parsed and written again has other bytes
        and fails the check: read it with <code>express.raw()</code> in Express or{' '}
        <code>await request.text()</code> in a Next.js route. Answer 400 when the check fails.
      </p>
      <h2>Answer quickly</h2>
      <p>
        Any 2xx answer within 5 seconds counts as delivered. Everything else is a failure, a
        redirect included. Save the event, answer, and do slow work afterwards.
      </p>
      <h2>Retries</h2>
      <p>
        An event is sent up to 8 times until it succeeds: at once, then after 10 seconds, 1 minute,
        5 minutes, 30 minutes, 2 hours, 6 hours and 12 hours, about 21 hours in all. After the last
        attempt the event is marked as failed and the owner of the organization is told. You can
        then send it again from the console, one event or all failed ones. Events are kept for 30
        days.
      </p>
      <h2>Duplicates and order</h2>
      <ul>
        <li>
          The same event can arrive twice, for example when your answer got lost. The{' '}
          <code>id</code> stays the same on every attempt: remember it and skip an event you already
          handled.
        </li>
        <li>
          Events can arrive in another order than they happened. Compare <code>createdAt</code>.
        </li>
      </ul>
      <h2>Pause, change the secret, test</h2>
      <ul>
        <li>
          <strong>Pause:</strong> a paused endpoint gets no new events. Events that were already
          waiting are sent once you switch it on again.
        </li>
        <li>
          <strong>Rotate secret:</strong> the new secret signs everything sent from then on, waiting
          events included. Until your server knows it, refuse the requests as usual: they are sent
          again later.
        </li>
        <li>
          <strong>Send a test:</strong> sends a signed <code>webhook.ping</code> right away and only
          once. Use it to check your address and your signature check.
        </li>
      </ul>
    </>
  );
}

export const en: DocBodies = {
  'getting-started': GettingStarted,
  authentication: Authentication,
  'rate-limits': RateLimits,
  'caching-and-pii': CachingAndPii,
  errors: Errors,
  webhooks: Webhooks,
};
