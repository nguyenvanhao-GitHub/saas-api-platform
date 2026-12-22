import Link from 'next/link';
import { CodeBlock } from '@/components/code-block';
import { config } from '@/lib/config';
import type { DocBodies } from '../index';

const gw = (path: string) => `${config.gatewayOrigin}/gw/acme${path}`;

function GettingStarted() {
  return (
    <>
      <p>
        게이트웨이는 고객과 여러분의 백엔드 사이에 위치합니다. 백엔드를 한 번 등록하고 API 키를
        발급하면 모든 요청은 다음과 같은 주소로 들어옵니다.
      </p>
      <CodeBlock code={`${config.gatewayOrigin}/gw/{organization}/{api}/{path}`} />
      <h2>1. 조직 만들기</h2>
      <p>
        콘솔에서 <a href={`${config.consoleUrl}/register`}>계정을 등록</a>합니다. 모든 계정에는
        조직이 하나씩 있으며, 조직의 슬러그가 <code>/gw/</code> 바로 뒤의 세그먼트가 됩니다. 동료를
        Owner, Admin, Developer, Support, Viewer 역할로 초대할 수 있습니다.
      </p>
      <h2>2. 업스트림 API 등록하기</h2>
      <p>
        콘솔에서 <strong>업스트림 API</strong> → <strong>API 추가</strong>를 열고 다음을 입력합니다.
      </p>
      <ul>
        <li>
          <strong>슬러그</strong>(예: <code>fx-rates</code>): 게이트웨이 경로의 두 번째
          세그먼트입니다.
        </li>
        <li>
          백엔드의 <strong>기본 URL</strong>(예: <code>https://api.example.com/v1</code>). SSRF를
          막기 위해 내부 주소(127.0.0.1, 10.x, 169.254.x…)는 거부됩니다.
        </li>
        <li>
          이 API의 <strong>타임아웃</strong>, <strong>GET 캐시 유지 시간</strong>,{' '}
          <strong>분당 요청 수</strong> 한도.
        </li>
      </ul>
      <h2>3. API 키 만들기</h2>
      <p>
        <strong>API 키</strong> → <strong>키 만들기</strong>를 엽니다. 키는 <code>sk_live_</code> +
        32자 형식이며 <strong>한 번만 표시</strong>됩니다. SHA-256 해시만 저장되므로 누구도 키를
        다시 볼 수 없습니다. 브라우저 코드가 아니라 API를 호출하는 백엔드의 환경 변수에 보관하세요.
      </p>
      <h2>4. 첫 요청 보내기</h2>
      <CodeBlock
        label="Terminal"
        code={`curl -i ${gw('/fx-rates/rates')} \\
  -H "X-API-KEY: $SAAS_API_KEY"`}
      />
      <p>
        <code>/fx-rates</code> 뒤의 모든 부분은 쿼리 문자열을 포함해 기본 URL 뒤에 붙습니다.
        응답에는 <code>X-RateLimit-Limit</code>, <code>X-RateLimit-Remaining</code>,{' '}
        <code>X-Cache</code>가 추가됩니다. 백엔드는 <code>X-Forwarded-For</code>(클라이언트의 실제
        IP), <code>X-Request-Id</code>, <code>X-Gateway-Organization</code>을 받으며,{' '}
        <code>X-API-KEY</code> 헤더와 쿠키는 전달되지 않습니다.
      </p>
      <p>
        다음으로 <Link href="/ko/docs/rate-limits">요청 한도</Link>와{' '}
        <Link href="/ko/docs/errors">오류 코드</Link>를 읽고 거부된 요청을 클라이언트에서 올바르게
        처리하세요.
      </p>
    </>
  );
}

function Authentication() {
  return (
    <>
      <p>
        게이트웨이로 보내는 모든 요청에는 <code>X-API-KEY</code> 헤더가 필요합니다. 키는 하나의
        조직에 속하며 그 조직의 API에서만 사용할 수 있습니다.
      </p>
      <CodeBlock code={`X-API-KEY: sk_live_7Qh2...`} />
      <h2>게이트웨이가 확인하는 항목</h2>
      <ol>
        <li>키 형식이 올바르고 존재하는지(SHA-256 해시가 일치하는지).</li>
        <li>
          키가 활성 상태이고 경로의 조직에 속하는지. 다른 조직의 키는 존재하지 않는 키로 취급됩니다.
        </li>
        <li>만료일을 설정했다면 아직 만료되지 않았는지.</li>
        <li>
          호출하는 API가 키의 <strong>범위</strong> 안에 있는지. 범위가 없는 키는 조직의 모든 API를
          호출할 수 있습니다.
        </li>
        <li>
          키에 <strong>IP 허용 목록</strong>(CIDR, 예: <code>203.0.113.0/24</code>)이 있다면
          클라이언트 IP가 그 안에 있는지.
        </li>
      </ol>
      <h2>인증 오류</h2>
      <table>
        <thead>
          <tr>
            <th>HTTP</th>
            <th>코드</th>
            <th>원인</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_MISSING</code>
            </td>
            <td>X-API-KEY 헤더가 없음</td>
          </tr>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_INVALID</code>
            </td>
            <td>잘못된 키이거나 폐기·일시 중지·다른 조직의 키</td>
          </tr>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_EXPIRED</code>
            </td>
            <td>키가 만료됨</td>
          </tr>
          <tr>
            <td>403</td>
            <td>
              <code>API_KEY_SCOPE</code>
            </td>
            <td>이 키로는 이 API를 호출할 수 없음</td>
          </tr>
          <tr>
            <td>403</td>
            <td>
              <code>API_KEY_IP_NOT_ALLOWED</code>
            </td>
            <td>클라이언트 IP가 키의 허용 목록에 없음</td>
          </tr>
        </tbody>
      </table>
      <h2>권장 사항</h2>
      <ul>
        <li>
          환경(staging, production)마다 키를 따로 써서 하나를 폐기해도 다른 곳에 영향이 없게 합니다.
        </li>
        <li>서버용 키는 범위와 IP를 제한하고, 유출이 의심되면 즉시 폐기합니다.</li>
        <li>브라우저에서 게이트웨이를 호출하지 마세요. 키가 페이지 소스에 그대로 보입니다.</li>
      </ul>
    </>
  );
}

function RateLimits() {
  return (
    <>
      <p>
        한도는 <strong>(API 키, API)</strong> 쌍마다 Redis에서 원자적으로 동작하는 토큰 버킷으로
        적용되므로 많은 요청이 동시에 들어와도 정확하게 지켜집니다. 키의 한도와 API의 한도 중 더
        엄격한 쪽이 적용됩니다.
      </p>
      <h2>모든 응답에 붙는 헤더</h2>
      <table>
        <thead>
          <tr>
            <th>헤더</th>
            <th>의미</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>X-RateLimit-Limit</code>
            </td>
            <td>분당 최대 요청 수</td>
          </tr>
          <tr>
            <td>
              <code>X-RateLimit-Remaining</code>
            </td>
            <td>현재 남은 요청 수</td>
          </tr>
          <tr>
            <td>
              <code>Retry-After</code>
            </td>
            <td>거부된 경우에만: 기다려야 할 초</td>
          </tr>
        </tbody>
      </table>
      <p>
        토큰은 매분 초기화되지 않고 일정한 속도로 다시 채워지므로, 클라이언트는 다음 분까지 기다리지
        말고 <code>Retry-After</code>만큼만 기다려야 합니다.
      </p>
      <h2>클라이언트에서 429 처리하기</h2>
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
      <h2>GET 응답 캐시</h2>
      <p>
        API의 캐시 유지 시간이 0보다 크면 게이트웨이는 <code>GET</code> 요청에 대한 <code>200</code>{' '}
        응답을 경로와 쿼리 문자열을 키로 Redis에 저장합니다. 압축되지 않았고 1MB 미만인 JSON,
        텍스트, XML 응답만 캐시됩니다.
      </p>
      <table>
        <thead>
          <tr>
            <th>X-Cache</th>
            <th>의미</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>HIT</code>
            </td>
            <td>캐시에서 반환됨. 백엔드는 요청을 받지 않음</td>
          </tr>
          <tr>
            <td>
              <code>MISS</code>
            </td>
            <td>백엔드를 호출하고 다음을 위해 응답을 캐시함</td>
          </tr>
          <tr>
            <td>
              <code>BYPASS</code>
            </td>
            <td>캐시하지 않음(GET 이외의 메서드, 캐시 꺼짐, 바이너리 응답)</td>
          </tr>
        </tbody>
      </table>
      <p>
        캐시에서 반환한 요청도 요청 한도에 포함됩니다. API 설정 변경은 즉시 적용되며, 이미 캐시된
        응답은 설정한 유지 시간이 지나면 만료됩니다.
      </p>
      <h2>개인 정보(PII) 마스킹</h2>
      <p>
        API에 <strong>엔드포인트 정책</strong>을 만들고 PII 마스킹을 켭니다. 게이트웨이는
        클라이언트로 보내기 전에 응답 안의 데이터를 가립니다.
      </p>
      <table>
        <thead>
          <tr>
            <th>유형</th>
            <th>변환 전</th>
            <th>변환 후</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>이메일</td>
            <td>
              <code>nguyenvanan@gmail.com</code>
            </td>
            <td>
              <code>ng***@gmail.com</code>
            </td>
          </tr>
          <tr>
            <td>베트남 전화번호</td>
            <td>
              <code>0912345678</code>
            </td>
            <td>
              <code>0912****78</code>
            </td>
          </tr>
          <tr>
            <td>카드 번호(13~19자리)</td>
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
        <code>password</code>, <code>token</code>, <code>address</code>처럼 민감한 이름의 필드는{' '}
        <code>***</code>로 바뀝니다. 그 필드가 객체나 목록이면 안의 모든 값이 가려집니다. JSON과
        일반 텍스트만 마스킹할 수 있으며, 다른 형식의 응답은 <code>PII_INSPECTION_REQUIRED</code>로
        거부됩니다.
      </p>
      <h2>정책 패턴</h2>
      <ul>
        <li>
          <code>*</code>는 경로 세그먼트 하나에만 일치합니다: <code>/customers/*</code>는{' '}
          <code>/customers/42</code>와 일치합니다.
        </li>
        <li>
          <code>**</code>는 그 뒤의 모든 것과 일치합니다: <code>/customers/**</code>는{' '}
          <code>/customers/42/orders</code>와도 일치합니다.
        </li>
        <li>
          메서드 <code>*</code>는 모든 메서드에 적용됩니다. 여러 정책이 일치하면 경로 범위가 가장
          좁은 정책이, 그다음에는 메서드가 구체적인 정책이 우선합니다.
        </li>
        <li>
          대소문자를 구분하지 않습니다: <code>/Customers/42</code>도 <code>/customers/*</code>와
          일치합니다.
        </li>
      </ul>
    </>
  );
}

const ERRORS: Array<[number, string, string]> = [
  [400, 'INVALID_PATH', '경로에 `..` 또는 잘못된 문자가 있습니다. 클라이언트의 URL을 고치세요.'],
  [
    401,
    'API_KEY_MISSING / INVALID / EXPIRED',
    '"API 키 인증"을 참고하세요. 자동으로 재시도하지 마세요.',
  ],
  [403, 'IP_BLOCKED', '조직 또는 플랫폼 방화벽이 IP를 차단했습니다.'],
  [
    403,
    'API_KEY_SCOPE / API_KEY_IP_NOT_ALLOWED',
    '이 키로는 해당 API 또는 IP가 허용되지 않습니다.',
  ],
  [
    404,
    'GATEWAY_ROUTE_NOT_FOUND',
    '조직 또는 API 슬러그가 잘못되었거나 API가 일시 중지되었습니다.',
  ],
  [413, 'PAYLOAD_TOO_LARGE', '요청 본문이 10MB를 넘습니다.'],
  [429, 'RATE_LIMITED', 'Retry-After 헤더만큼 기다린 뒤 다시 보내세요.'],
  [502, 'UPSTREAM_UNAVAILABLE', '백엔드에 연결할 수 없습니다. 잠시 후 다시 시도할 수 있습니다.'],
  [
    502,
    'PII_INSPECTION_REQUIRED',
    '마스킹할 응답이 올바른 UTF-8 JSON 또는 일반 텍스트가 아닙니다.',
  ],
  [502, 'UPSTREAM_BLOCKED', '백엔드가 금지된 내부 주소를 가리킵니다.'],
  [502, 'UPSTREAM_RESPONSE_TOO_LARGE', '마스킹하거나 캐시할 응답이 1MB를 넘습니다.'],
  [
    503,
    'UPSTREAM_CIRCUIT_OPEN',
    '백엔드가 계속 실패해서 게이트웨이가 잠시 멈췄습니다. Retry-After만큼 기다리세요.',
  ],
  [504, 'UPSTREAM_TIMEOUT', '백엔드가 API 타임아웃 안에 응답하지 않았습니다.'],
];

function Errors() {
  return (
    <>
      <p>
        게이트웨이가 만드는 오류는 <a href="https://www.rfc-editor.org/rfc/rfc9457">RFC 9457</a>
        (problem details, RFC 7807의 후속)을 따르며{' '}
        <code>Content-Type: application/problem+json</code>
        으로, <code>Accept-Language</code> 헤더의 언어로 반환됩니다. 백엔드가 반환한 오류는 그대로
        전달됩니다.
      </p>
      <CodeBlock
        label="HTTP 429"
        code={`{
  "type": "about:blank",
  "title": "Too Many Requests",
  "status": 429,
  "detail": "요청 한도를 초과했습니다",
  "code": "RATE_LIMITED",
  "instance": "/gw/acme/fx-rates/rates",
  "correlationId": "5f0c…",
  "timestamp": "2026-12-16T08:00:00.000Z"
}`}
      />
      <p>
        <code>detail</code> 문구가 아니라 <code>code</code> 필드로 분기하세요. 운영팀에 오류를
        보고할 때는 <code>correlationId</code>를 함께 보내세요.
      </p>
      <h2>오류 코드 목록</h2>
      <table>
        <thead>
          <tr>
            <th>HTTP</th>
            <th>코드</th>
            <th>의미와 대처 방법</th>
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

export const ko: DocBodies = {
  'getting-started': GettingStarted,
  authentication: Authentication,
  'rate-limits': RateLimits,
  'caching-and-pii': CachingAndPii,
  errors: Errors,
};
