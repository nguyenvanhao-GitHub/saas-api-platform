import Link from 'next/link';
import { CodeBlock } from '@/components/code-block';
import { config } from '@/lib/config';
import type { DocBodies } from '../index';

const gw = (path: string) => `${config.gatewayOrigin}/gw/acme${path}`;

function GettingStarted() {
  return (
    <>
      <p>
        网关位于你的客户和你的后端之间。你只需注册一次后端并分发 API
        密钥，所有请求都会发送到类似下面的地址：
      </p>
      <CodeBlock code={`${config.gatewayOrigin}/gw/{organization}/{api}/{path}`} />
      <h2>1. 创建组织</h2>
      <p>
        在控制台<a href={`${config.consoleUrl}/register`}>注册账户</a>。每个账户都带有一个组织，其
        slug 就是 <code>/gw/</code> 之后的第一段。你可以邀请同事担任
        Owner、Admin、Developer、Support 或 Viewer。
      </p>
      <h2>2. 注册上游 API</h2>
      <p>
        在控制台打开<strong>上游 API</strong> → <strong>添加 API</strong>，填写：
      </p>
      <ul>
        <li>
          <strong>slug</strong>，例如 <code>fx-rates</code>：网关路径的第二段。
        </li>
        <li>
          后端的<strong>基础 URL</strong>，例如 <code>https://api.example.com/v1</code>
          。为防止 SSRF，内部地址（127.0.0.1、10.x、169.254.x…）会被拒绝。
        </li>
        <li>
          该 API 的<strong>超时时间</strong>、<strong>GET 缓存时长</strong>和
          <strong>每分钟请求数</strong>上限。
        </li>
      </ul>
      <h2>3. 创建 API 密钥</h2>
      <p>
        打开 <strong>API 密钥</strong> → <strong>创建密钥</strong>。密钥格式为 <code>sk_live_</code>{' '}
        加 32 个字符，并且<strong>只显示一次</strong>：系统只保存 SHA-256
        哈希，任何人都无法再次查看。请把它放在调用 API 的后端的环境变量里，而不是浏览器代码中。
      </p>
      <h2>4. 发送第一个请求</h2>
      <CodeBlock
        label="Terminal"
        code={`curl -i ${gw('/fx-rates/rates')} \\
  -H "X-API-KEY: $SAAS_API_KEY"`}
      />
      <p>
        <code>/fx-rates</code> 之后的部分（包括查询字符串）会拼接到基础 URL 后面。响应会附带{' '}
        <code>X-RateLimit-Limit</code>、<code>X-RateLimit-Remaining</code> 和 <code>X-Cache</code>
        。你的后端会收到 <code>X-Forwarded-For</code>（客户端真实 IP）、<code>X-Request-Id</code> 和{' '}
        <code>X-Gateway-Organization</code>；<code>X-API-KEY</code> 请求头和 Cookie 永远不会被转发。
      </p>
      <p>
        接下来请阅读<Link href="/zh/docs/rate-limits">频率限制</Link>和
        <Link href="/zh/docs/errors">错误码</Link>，让客户端正确处理被拒绝的情况。
      </p>
    </>
  );
}

function Authentication() {
  return (
    <>
      <p>
        发往网关的每个请求都需要 <code>X-API-KEY</code>{' '}
        请求头。一个密钥只属于一个组织，也只能用于该组织的 API。
      </p>
      <CodeBlock code={`X-API-KEY: sk_live_7Qh2...`} />
      <h2>网关会检查什么</h2>
      <ol>
        <li>密钥格式正确且存在（SHA-256 哈希匹配）。</li>
        <li>密钥处于启用状态，并属于路径中的组织。其他组织的密钥会被当作不存在。</li>
        <li>如果设置了有效期，密钥尚未过期。</li>
        <li>
          所调用的 API 在密钥的<strong>范围</strong>内。没有设置范围的密钥可以调用组织的所有 API。
        </li>
        <li>
          如果密钥有 <strong>IP 白名单</strong>（CIDR，例如 <code>203.0.113.0/24</code>
          ），客户端 IP 必须在其中。
        </li>
      </ol>
      <h2>认证错误</h2>
      <table>
        <thead>
          <tr>
            <th>HTTP</th>
            <th>代码</th>
            <th>原因</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_MISSING</code>
            </td>
            <td>缺少 X-API-KEY 请求头</td>
          </tr>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_INVALID</code>
            </td>
            <td>密钥错误，或已吊销、已暂停、属于其他组织</td>
          </tr>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_EXPIRED</code>
            </td>
            <td>密钥已过期</td>
          </tr>
          <tr>
            <td>403</td>
            <td>
              <code>API_KEY_SCOPE</code>
            </td>
            <td>该密钥不能调用此 API</td>
          </tr>
          <tr>
            <td>403</td>
            <td>
              <code>API_KEY_IP_NOT_ALLOWED</code>
            </td>
            <td>客户端 IP 不在密钥的白名单中</td>
          </tr>
        </tbody>
      </table>
      <h2>最佳实践</h2>
      <ul>
        <li>每个环境（staging、production）使用一个密钥，吊销其中一个不会影响其他环境。</li>
        <li>限制服务器密钥的范围和 IP；一旦怀疑泄露，立即吊销。</li>
        <li>不要在浏览器中调用网关：密钥会暴露在页面源代码里。</li>
      </ul>
    </>
  );
}

function RateLimits() {
  return (
    <>
      <p>
        限制按每个<strong>（API 密钥，API）</strong>组合，用在 Redis
        中原子执行的令牌桶实现，因此即使大量请求同时到达也能准确生效。密钥的限制和 API
        的限制中，取更严格的一个。
      </p>
      <h2>每个响应都带的响应头</h2>
      <table>
        <thead>
          <tr>
            <th>响应头</th>
            <th>含义</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>X-RateLimit-Limit</code>
            </td>
            <td>每分钟最多请求数</td>
          </tr>
          <tr>
            <td>
              <code>X-RateLimit-Remaining</code>
            </td>
            <td>当前剩余请求数</td>
          </tr>
          <tr>
            <td>
              <code>Retry-After</code>
            </td>
            <td>仅在被拒绝时：需要等待的秒数</td>
          </tr>
        </tbody>
      </table>
      <p>
        令牌以固定速度补充，而不是每分钟开始时重置，所以客户端应准确等待 <code>Retry-After</code>{' '}
        秒，而不是等到下一分钟。
      </p>
      <h2>在客户端处理 429</h2>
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
      <h2>GET 响应缓存</h2>
      <p>
        当 API 的缓存时长大于 0 时，网关会把 <code>GET</code> 请求的 <code>200</code>{' '}
        响应按路径和查询字符串存入 Redis。只有未压缩且小于 1 MB 的 JSON、文本或 XML 响应会被缓存。
      </p>
      <table>
        <thead>
          <tr>
            <th>X-Cache</th>
            <th>含义</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>HIT</code>
            </td>
            <td>从缓存返回，你的后端没有收到请求</td>
          </tr>
          <tr>
            <td>
              <code>MISS</code>
            </td>
            <td>调用了后端，并为下次缓存了响应</td>
          </tr>
          <tr>
            <td>
              <code>BYPASS</code>
            </td>
            <td>不缓存（非 GET 方法、关闭了缓存或二进制响应）</td>
          </tr>
        </tbody>
      </table>
      <p>
        从缓存返回的请求仍然计入频率限制。修改 API
        设置会立即生效；已经缓存的响应在配置的时长后过期。
      </p>
      <h2>个人数据（PII）脱敏</h2>
      <p>
        为 API 创建<strong>端点策略</strong>并开启 PII
        脱敏。网关会在把响应发给客户端之前对其中的数据进行遮盖：
      </p>
      <table>
        <thead>
          <tr>
            <th>类型</th>
            <th>处理前</th>
            <th>处理后</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>电子邮件</td>
            <td>
              <code>nguyenvanan@gmail.com</code>
            </td>
            <td>
              <code>ng***@gmail.com</code>
            </td>
          </tr>
          <tr>
            <td>越南手机号</td>
            <td>
              <code>0912345678</code>
            </td>
            <td>
              <code>0912****78</code>
            </td>
          </tr>
          <tr>
            <td>卡号（13–19 位）</td>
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
        名称敏感的字段（如 <code>password</code>、<code>token</code>、<code>address</code>）会变成{' '}
        <code>***</code>
        。如果该字段是对象或列表，其中的所有值都会被隐藏。只有 JSON
        和纯文本可以脱敏，其他格式的响应会以 <code>PII_INSPECTION_REQUIRED</code> 拒绝。
      </p>
      <h2>策略模式</h2>
      <ul>
        <li>
          <code>*</code> 只匹配一段路径：<code>/customers/*</code> 匹配 <code>/customers/42</code>。
        </li>
        <li>
          <code>**</code> 匹配其后的所有内容：<code>/customers/**</code> 也匹配{' '}
          <code>/customers/42/orders</code>。
        </li>
        <li>
          方法 <code>*</code>{' '}
          适用于所有方法。多个策略同时匹配时，路径范围最窄的策略优先，其次是指定了具体方法的策略。
        </li>
        <li>
          不区分大小写：<code>/Customers/42</code> 也匹配 <code>/customers/*</code>。
        </li>
      </ul>
    </>
  );
}

const ERRORS: Array<[number, string, string]> = [
  [400, 'INVALID_PATH', '路径包含 `..` 或非法字符。请修正客户端的 URL。'],
  [401, 'API_KEY_MISSING / INVALID / EXPIRED', '参见“API 密钥认证”。不要自动重试。'],
  [403, 'IP_BLOCKED', 'IP 被组织或平台防火墙拦截。'],
  [403, 'API_KEY_SCOPE / API_KEY_IP_NOT_ALLOWED', '该密钥不允许访问此 API 或来自此 IP。'],
  [404, 'GATEWAY_ROUTE_NOT_FOUND', '组织或 API 的 slug 错误，或 API 已暂停。'],
  [413, 'PAYLOAD_TOO_LARGE', '请求体超过 10 MB。'],
  [429, 'RATE_LIMITED', '等待 Retry-After 响应头给出的秒数后再发送。'],
  [502, 'UPSTREAM_UNAVAILABLE', '无法连接你的后端，可以稍后重试。'],
  [502, 'PII_INSPECTION_REQUIRED', '需要脱敏的响应不是有效的 UTF-8 JSON 或纯文本。'],
  [502, 'UPSTREAM_BLOCKED', '你的后端指向被禁止的内部地址。'],
  [502, 'UPSTREAM_RESPONSE_TOO_LARGE', '需要脱敏或缓存的响应超过 1 MB。'],
  [503, 'UPSTREAM_CIRCUIT_OPEN', '你的后端连续失败，网关已暂时停止转发。请等待 Retry-After。'],
  [504, 'UPSTREAM_TIMEOUT', '你的后端没有在 API 超时时间内响应。'],
];

function Errors() {
  return (
    <>
      <p>
        网关产生的错误遵循 <a href="https://www.rfc-editor.org/rfc/rfc9457">RFC 9457</a>
        （problem details，取代 RFC 7807），使用 <code>Content-Type: application/problem+json</code>
        ，并以 <code>Accept-Language</code> 请求头的语言返回。你的后端返回的错误会原样转发。
      </p>
      <CodeBlock
        label="HTTP 429"
        code={`{
  "type": "about:blank",
  "title": "Too Many Requests",
  "status": 429,
  "detail": "超出调用频率限制",
  "code": "RATE_LIMITED",
  "instance": "/gw/acme/fx-rates/rates",
  "correlationId": "5f0c…",
  "timestamp": "2026-12-16T08:00:00.000Z"
}`}
      />
      <p>
        请根据 <code>code</code> 字段而不是 <code>detail</code>{' '}
        文本来分支处理。向运维团队报告错误时，请附上 <code>correlationId</code>。
      </p>
      <h2>错误码列表</h2>
      <table>
        <thead>
          <tr>
            <th>HTTP</th>
            <th>代码</th>
            <th>含义与处理方法</th>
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

export const zh: DocBodies = {
  'getting-started': GettingStarted,
  authentication: Authentication,
  'rate-limits': RateLimits,
  'caching-and-pii': CachingAndPii,
  errors: Errors,
};
