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
        网关位于你的客户和你的后端之间。你只需注册一次后端并分发 API
        密钥，所有请求都会发送到类似下面的地址：
      </p>
      <CodeBlock code={`${config.gatewayOrigin}/gw/{organization}/{api}/{path}`} />
      <h2>1. 创建组织</h2>
      <p>
        在控制台<a href={consoleLink('register', 'zh')}>注册账户</a>。每个账户都带有一个组织，其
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
          。必须使用 <code>https://</code>
          ；为防止 SSRF，内部地址（127.0.0.1、10.x、169.254.x…）会被拒绝。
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
        <code>X-RateLimit-Limit</code>、<code>X-RateLimit-Remaining</code>、<code>X-Cache</code> 和{' '}
        <code>X-Request-Id</code>。你的后端会收到 <code>X-Forwarded-For</code>（客户端真实
        IP）、相同的 <code>X-Request-Id</code> 和 <code>X-Gateway-Organization</code>。Cookie
        不会经过网关：<code>X-API-KEY</code> 和 <code>Cookie</code>{' '}
        请求头不会发送到你的后端，后端响应中的 <code>Set-Cookie</code> 会被删除。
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
        每个请求都要通过两个限制。两者都是在 Redis
        中原子执行的令牌桶，因此即使大量请求同时到达也能准确生效。
      </p>
      <ul>
        <li>
          <strong>密钥和 API。</strong>每个（API 密钥，API）组合取密钥的限制和 API
          的限制中更严格的一个。新密钥从每分钟 60 次请求开始，新 API 从 600
          次开始，两者都可以在控制台中修改。
        </li>
        <li>
          <strong>套餐。</strong>套餐的每分钟请求数由组织的所有密钥和所有 API
          共用。没有套餐时，不存在此限制。
        </li>
      </ul>
      <p>
        因此，每分钟 600 次的套餐不会提高新密钥的 60 次上限：请为每个密钥设置其客户端所需的上限。
      </p>
      <h2>频率限制响应头</h2>
      <p>
        密钥通过验证后，每个响应（包括错误）都带有两个 <code>X-RateLimit</code>{' '}
        响应头。它们描述剩余请求最少的那个限制，也可能是套餐的限制。401、403、404、
        <code>INTERNAL_ERROR</code> 和 <code>SERVICE_UNAVAILABLE</code>{' '}
        的响应没有这两个响应头，因此不要把缺少响应头当作 0。
      </p>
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
            <td>
              仅在 <code>RATE_LIMITED</code> 和 <code>UPSTREAM_CIRCUIT_OPEN</code>{' '}
              时：需要等待的秒数
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        令牌以固定速度补充，而不是每分钟开始时重置，所以客户端应准确等待 <code>Retry-After</code>{' '}
        秒，而不是等到下一分钟。
      </p>
      <h2>在客户端处理 429 和 503</h2>
      <p>
        返回 <code>RATE_LIMITED</code> 和 <code>UPSTREAM_CIRCUIT_OPEN</code>{' '}
        时，网关在调用你的后端之前就已拒绝请求，因此 <code>POST</code> 也可以安全地重新发送。
      </p>
      <CodeBlock label="Node.js 20+" code={CALL_GATEWAY_SAMPLE} />
      <h2>哪些调用会计费</h2>
      <p>
        只有返回 2xx 并完整送达的调用才计费，包括从缓存返回的响应。被拒绝或失败的调用不收费。
        按量和阶梯套餐每月包含 1,000 次调用，固定套餐包含所有调用。月份按 UTC 计算。
      </p>
    </>
  );
}

function CachingAndPii() {
  return (
    <>
      <h2>GET 响应缓存</h2>
      <p>
        当 API 的缓存时长大于 0 时，网关会把 <code>GET</code> 请求的 <code>200</code> 响应存入
        Redis。路径、查询字符串和请求头都相同的请求，无论使用组织的哪个密钥，都会得到这份已保存的响应。
        <code>User-Agent</code> 这类不影响内容的请求头不参与比较。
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
            <td>调用了后端，但由于下列原因之一没有缓存</td>
          </tr>
        </tbody>
      </table>
      <p>以下情况不会缓存响应：</p>
      <ul>
        <li>API 关闭了缓存，或方法不是 GET；</li>
        <li>
          请求带有 <code>Authorization</code>、<code>Cookie</code>、<code>Range</code>、
          <code>Cache-Control</code>、<code>Pragma</code>，或 <code>If-None-Match</code>{' '}
          之类的条件请求头；
        </li>
        <li>
          后端返回了 <code>Set-Cookie</code>、<code>Cache-Control</code>、<code>Expires</code>，或{' '}
          <code>Vary</code> 中有 <code>Accept</code>、<code>Accept-Language</code>、
          <code>Accept-Encoding</code> 以外的值；
        </li>
        <li>
          响应不是 <code>200</code>、经过压缩、超过 1 MB，或不是 JSON、文本或 XML。
        </li>
      </ul>
      <p>
        从缓存返回的请求仍然计入频率限制，并与其他成功的调用一样计费。修改 API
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
              <code>0912345678</code>，包括 <code>+84</code> 格式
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
        。如果该字段是对象或列表，其中的所有值都会被隐藏。只有不超过 1 MB 的 JSON
        和纯文本可以脱敏。其他格式的响应会以 <code>PII_INSPECTION_REQUIRED</code>{' '}
        拒绝，包括后端返回的 HTML 错误页面。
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
  [403, 'ORGANIZATION_SUSPENDED', '平台已暂停该组织。组织的所有者可以在控制台通知中查看原因。'],
  [404, 'GATEWAY_ROUTE_NOT_FOUND', '组织或 API 的 slug 错误，或 API 已暂停。'],
  [413, 'PAYLOAD_TOO_LARGE', '请求体超过 10 MB。'],
  [429, 'RATE_LIMITED', '等待 Retry-After 响应头给出的秒数后再发送。'],
  [
    500,
    'INTERNAL_ERROR',
    '网关自身出错，你的后端可能已经处理了这次调用。GET 可以直接重发；只有后端能识别重复请求时才重发 POST。',
  ],
  [502, 'UPSTREAM_UNAVAILABLE', '无法连接你的后端，可以稍后重试。'],
  [502, 'PII_INSPECTION_REQUIRED', '需要脱敏的响应不是有效的 UTF-8 JSON 或纯文本。'],
  [502, 'UPSTREAM_BLOCKED', '你的后端指向被禁止的内部地址。'],
  [502, 'UPSTREAM_RESPONSE_TOO_LARGE', '需要脱敏的响应超过 1 MB。'],
  [503, 'SERVICE_UNAVAILABLE', '网关暂时无法检查限制，没有调用你的后端。请几秒后重试。'],
  [503, 'UPSTREAM_CIRCUIT_OPEN', '你的后端连续失败，网关已暂时停止转发。请等待 Retry-After。'],
  [504, 'UPSTREAM_TIMEOUT', '你的后端没有在 API 超时时间内响应。'],
];

function Errors() {
  return (
    <>
      <p>
        网关产生的错误遵循 <a href="https://www.rfc-editor.org/rfc/rfc9457">RFC 9457</a>
        （problem details，取代 RFC 7807），使用 <code>Content-Type: application/problem+json</code>
        。文字使用 <code>Accept-Language</code> 请求头的语言（<code>vi</code>、<code>en</code>、
        <code>ja</code>、<code>ko</code> 或 <code>zh</code>），没有该请求头时使用越南语。
      </p>
      <p>
        你的后端返回的错误会原样转发。例外是开启了 PII 脱敏的端点：无法脱敏的响应会变成{' '}
        <code>PII_INSPECTION_REQUIRED</code>。
      </p>
      <CodeBlock label="Accept-Language: zh" code={problemSample('超出调用频率限制')} />
      <p>
        请根据 <code>code</code> 字段而不是 <code>detail</code>{' '}
        文本来分支处理。报告错误时，请附上响应的 <code>X-Request-Id</code>{' '}
        响应头：用它可以在控制台的追踪中找到这次调用。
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

function Webhooks() {
  return (
    <>
      <p>
        Webhook 会把组织中发生的事情通知给你的服务器，你无需反复查询。在控制台打开{' '}
        <strong>Webhook</strong>，填写以 <code>https://</code> 开头的地址并选择事件。签名密钥{' '}
        <code>whsec_…</code> 只显示一次，请保存在你的服务器可以读取的地方。
      </p>
      <h2>事件</h2>
      <table>
        <thead>
          <tr>
            <th>事件</th>
            <th>发送时机</th>
            <th>data 中的字段</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>invoice.issued</code>
            </td>
            <td>开具了月度发票</td>
            <td>invoiceId, invoiceNumber, periodStart, periodEnd, amountUsd, amountVnd</td>
          </tr>
          <tr>
            <td>
              <code>invoice.paid</code>
            </td>
            <td>发票已付款</td>
            <td>invoiceId, invoiceNumber, amountUsd, paidVnd, transactionReference</td>
          </tr>
          <tr>
            <td>
              <code>invoice.cancelled</code>
            </td>
            <td>未付款的发票被取消</td>
            <td>invoiceId, invoiceNumber, reason</td>
          </tr>
          <tr>
            <td>
              <code>subscription.created</code>
            </td>
            <td>组织购买了套餐</td>
            <td>subscriptionId, productCode, planType</td>
          </tr>
          <tr>
            <td>
              <code>subscription.cancelled</code>
            </td>
            <td>套餐已结束，包括被其他套餐替换</td>
            <td>subscriptionId, productCode</td>
          </tr>
          <tr>
            <td>
              <code>usage.alert</code>
            </td>
            <td>用量达到你设置的阈值，每个阈值每月一次</td>
            <td>percent, used, quota, threshold</td>
          </tr>
          <tr>
            <td>
              <code>webhook.ping</code>
            </td>
            <td>
              你点击了<strong>发送测试</strong>
            </td>
            <td>endpointId</td>
          </tr>
        </tbody>
      </table>
      <h2>请求内容</h2>
      <p>
        每个事件都是带 JSON 请求体的 <code>POST</code>
        。这里为了便于阅读做了排版，实际的请求体只有一行。<code>createdAt</code> 是事件发生的时间。
      </p>
      <CodeBlock label="invoice.paid" code={WEBHOOK_REQUEST_SAMPLE} />
      <h2>验证签名</h2>
      <p>
        任何人都可以向你的地址发送请求，因此在信任请求体之前请检查 <code>X-Webhook-Signature</code>
        。<code>t</code> 是发送时间（秒），<code>v1</code> 是对 <code>t</code>
        、一个英文句点和原始请求体计算的 HMAC-SHA256，密钥为完整的签名密钥。
      </p>
      <CodeBlock label="Node.js 20+" code={VERIFY_WEBHOOK_SAMPLE} />
      <p>
        请使用收到时的原始请求体。解析后再写出的请求体字节会不同，无法通过验证：在 Express 中用{' '}
        <code>express.raw()</code> 读取，在 Next.js 路由中用 <code>await request.text()</code>{' '}
        读取。验证失败时返回 400。
      </p>
      <h2>尽快响应</h2>
      <p>
        5 秒内返回任意 2xx
        即视为送达。其他情况都算失败，包括重定向。请先保存事件并响应，再处理耗时的工作。
      </p>
      <h2>重发</h2>
      <p>
        每个事件最多发送 8 次，直到成功：第一次立即发送，之后分别间隔 10 秒、1 分钟、5 分钟、30
        分钟、2 小时、6 小时和 12 小时，总共约 21
        小时。最后一次尝试后，事件会标记为失败，并通知组织的所有者。之后可以在控制台中重新发送单个事件或所有失败的事件。事件保存
        30 天。
      </p>
      <h2>重复与顺序</h2>
      <ul>
        <li>
          同一事件可能到达两次，例如你的响应在途中丢失时。每次尝试的 <code>id</code>{' '}
          都相同：请记录下来，跳过已经处理过的事件。
        </li>
        <li>
          事件到达的顺序可能与发生的顺序不同。请比较 <code>createdAt</code>。
        </li>
      </ul>
      <h2>暂停、轮换密钥、测试</h2>
      <ul>
        <li>
          <strong>暂停：</strong>已暂停的端点不会收到新事件。之前已在等待的事件会在重新启用后发送。
        </li>
        <li>
          <strong>轮换密钥：</strong>
          此后发送的所有内容都用新密钥签名，包括等待中的事件。在你的服务器配置好新密钥之前，照常拒绝请求即可，之后会重新发送。
        </li>
        <li>
          <strong>发送测试：</strong>立即发送一次带签名的 <code>webhook.ping</code>
          ，不会重发。可用来检查地址和签名验证。
        </li>
      </ul>
    </>
  );
}

export const zh: DocBodies = {
  'getting-started': GettingStarted,
  authentication: Authentication,
  'rate-limits': RateLimits,
  'caching-and-pii': CachingAndPii,
  errors: Errors,
  webhooks: Webhooks,
};
