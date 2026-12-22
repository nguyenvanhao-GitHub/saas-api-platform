import Link from 'next/link';
import { CodeBlock } from '@/components/code-block';
import { config } from '@/lib/config';
import type { DocBodies } from '../index';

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
        <a href={`${config.consoleUrl}/register`}>Sign up</a> in the console. Every account comes
        with an organization; its slug is the first segment after <code>/gw/</code>. You can invite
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
          <code>https://api.example.com/v1</code>. Internal addresses (127.0.0.1, 10.x, 169.254.x…)
          are refused to prevent SSRF.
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
        The response adds <code>X-RateLimit-Limit</code>, <code>X-RateLimit-Remaining</code> and{' '}
        <code>X-Cache</code>. Your backend receives <code>X-Forwarded-For</code> (the client&apos;s
        real IP), <code>X-Request-Id</code> and <code>X-Gateway-Organization</code>; the{' '}
        <code>X-API-KEY</code> header and cookies are never forwarded.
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
        Limits apply to each <strong>(API key, API)</strong> pair with a token bucket that runs
        atomically in Redis, so they hold even when many requests arrive at once. The stricter of
        the key&apos;s limit and the API&apos;s limit applies.
      </p>
      <h2>Headers on every response</h2>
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
            <td>Only when refused: seconds to wait</td>
          </tr>
        </tbody>
      </table>
      <p>
        Tokens refill steadily rather than resetting at the start of each minute, so clients should
        wait exactly <code>Retry-After</code> instead of waiting for the next minute.
      </p>
      <h2>Handling 429 in the client</h2>
      <CodeBlock
        label="Node.js 20+"
        code={`async function callGateway(url, init = {}, attempt = 0) {
  const res = await fetch(url, {
    ...init,
    headers: { ...init.headers, 'X-API-KEY': process.env.SAAS_API_KEY },
  });
  if (res.status === 429 && attempt < 3) {
    const waitSeconds = Number(res.headers.get('retry-after') ?? 1);
    await new Promise((r) => setTimeout(r, waitSeconds * 1000));
    return callGateway(url, init, attempt + 1);
  }
  return res;
}`}
      />
    </>
  );
}

function CachingAndPii() {
  return (
    <>
      <h2>GET response caching</h2>
      <p>
        When an API has a cache lifetime above 0, the gateway stores <code>200</code> responses to{' '}
        <code>GET</code> requests in Redis, keyed by path and query string. Only JSON, text or XML
        responses that are not compressed and under 1 MB are cached.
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
            <td>No caching (a method other than GET, caching off, or a binary response)</td>
          </tr>
        </tbody>
      </table>
      <p>
        Rate limits still count requests served from the cache. Changes to an API&apos;s settings
        apply at once; responses already cached expire after the configured lifetime.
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
              <code>0912345678</code>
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
        every value inside it is hidden. Only JSON and plain text can be masked; any other response
        is refused with <code>PII_INSPECTION_REQUIRED</code>.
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
  [404, 'GATEWAY_ROUTE_NOT_FOUND', 'Wrong organization or API slug, or the API is paused.'],
  [413, 'PAYLOAD_TOO_LARGE', 'The request body is larger than 10 MB.'],
  [429, 'RATE_LIMITED', 'Wait for the Retry-After header, then send again.'],
  [502, 'UPSTREAM_UNAVAILABLE', 'Could not connect to your backend. You may retry later.'],
  [502, 'PII_INSPECTION_REQUIRED', 'A response to mask is not valid JSON or plain text in UTF-8.'],
  [502, 'UPSTREAM_BLOCKED', 'Your backend points to a forbidden internal address.'],
  [502, 'UPSTREAM_RESPONSE_TOO_LARGE', 'A response to mask or cache is over 1 MB.'],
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
        replaces RFC 7807) with <code>Content-Type: application/problem+json</code>, in the language
        of your <code>Accept-Language</code> header. Errors returned by your backend are passed on
        unchanged.
      </p>
      <CodeBlock
        label="HTTP 429"
        code={`{
  "type": "about:blank",
  "title": "Too Many Requests",
  "status": 429,
  "detail": "Rate limit exceeded",
  "code": "RATE_LIMITED",
  "instance": "/gw/acme/fx-rates/rates",
  "correlationId": "5f0c…",
  "timestamp": "2026-12-16T08:00:00.000Z"
}`}
      />
      <p>
        Branch on the <code>code</code> field, not on the <code>detail</code> text. When reporting
        an error to operations, include the <code>correlationId</code>.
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

export const en: DocBodies = {
  'getting-started': GettingStarted,
  authentication: Authentication,
  'rate-limits': RateLimits,
  'caching-and-pii': CachingAndPii,
  errors: Errors,
};
