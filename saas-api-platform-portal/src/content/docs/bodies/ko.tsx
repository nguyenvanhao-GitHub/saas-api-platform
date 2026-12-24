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
        게이트웨이는 고객과 여러분의 백엔드 사이에 위치합니다. 백엔드를 한 번 등록하고 API 키를
        발급하면 모든 요청은 다음과 같은 주소로 들어옵니다.
      </p>
      <CodeBlock code={`${config.gatewayOrigin}/gw/{organization}/{api}/{path}`} />
      <h2>1. 조직 만들기</h2>
      <p>
        콘솔에서 <a href={consoleLink('register', 'ko')}>계정을 등록</a>합니다. 모든 계정에는 조직이
        하나씩 있으며, 조직의 슬러그가 <code>/gw/</code> 바로 뒤의 세그먼트가 됩니다. 동료를 Owner,
        Admin, Developer, Support, Viewer 역할로 초대할 수 있습니다.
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
          백엔드의 <strong>기본 URL</strong>(예: <code>https://api.example.com/v1</code>).{' '}
          <code>https://</code>로 시작해야 하며, SSRF를 막기 위해 내부 주소(127.0.0.1, 10.x,
          169.254.x…)는 거부됩니다.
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
        <code>X-Cache</code>, <code>X-Request-Id</code>가 추가됩니다. 백엔드는{' '}
        <code>X-Forwarded-For</code>(클라이언트의 실제 IP), 같은 <code>X-Request-Id</code>,{' '}
        <code>X-Gateway-Organization</code>을 받습니다. 쿠키는 게이트웨이를 통과하지 않습니다.{' '}
        <code>X-API-KEY</code>와 <code>Cookie</code> 헤더는 백엔드로 보내지 않으며,{' '}
        <code>Set-Cookie</code>는 백엔드의 응답에서 제거됩니다.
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
        모든 요청은 두 가지 한도를 거칩니다. 둘 다 Redis에서 원자적으로 동작하는 토큰 버킷이므로
        많은 요청이 동시에 들어와도 정확하게 지켜집니다.
      </p>
      <ul>
        <li>
          <strong>키와 API.</strong> (API 키, API) 쌍마다 키의 한도와 API의 한도 중 더 엄격한 쪽이
          적용됩니다. 새 키는 분당 60건, 새 API는 분당 600건에서 시작하며 둘 다 콘솔에서 바꿀 수
          있습니다.
        </li>
        <li>
          <strong>요금제.</strong> 요금제의 분당 요청 수는 조직의 모든 키와 모든 API를 합쳐서
          계산합니다. 요금제가 없으면 이 한도도 없습니다.
        </li>
      </ul>
      <p>
        따라서 분당 600건 요금제라도 새 키의 60건은 그대로입니다. 키마다 클라이언트에 필요한 한도를
        설정하세요.
      </p>
      <h2>요청 한도 헤더</h2>
      <p>
        키가 확인되면 오류를 포함한 모든 응답에 <code>X-RateLimit</code> 헤더 두 개가 붙습니다. 값은
        남은 요청이 가장 적은 한도의 것이며, 요금제의 한도일 수도 있습니다. 401, 403, 404,{' '}
        <code>INTERNAL_ERROR</code>, <code>SERVICE_UNAVAILABLE</code> 응답에는 붙지 않으므로, 헤더가
        없다고 해서 0으로 읽지 마세요.
      </p>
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
            <td>
              <code>RATE_LIMITED</code>와 <code>UPSTREAM_CIRCUIT_OPEN</code>에만: 기다려야 할 초
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        토큰은 매분 초기화되지 않고 일정한 속도로 다시 채워지므로, 클라이언트는 다음 분까지 기다리지
        말고 <code>Retry-After</code>만큼만 기다려야 합니다.
      </p>
      <h2>클라이언트에서 429와 503 처리하기</h2>
      <p>
        <code>RATE_LIMITED</code>와 <code>UPSTREAM_CIRCUIT_OPEN</code>은 게이트웨이가 백엔드를
        호출하기 전에 거부한 것이므로 <code>POST</code>도 안전하게 다시 보낼 수 있습니다.
      </p>
      <CodeBlock label="Node.js 20+" code={CALL_GATEWAY_SAMPLE} />
      <h2>과금 대상</h2>
      <p>
        2xx 응답이 끝까지 전달된 호출만 과금되며, 캐시에서 반환한 응답도 포함됩니다. 거부되거나
        실패한 호출은 무료입니다. 종량 요금제와 단계 요금제는 매월 1,000건을 포함하고, 고정 요금제는
        모든 호출을 포함합니다. 월은 UTC 기준입니다.
      </p>
    </>
  );
}

function CachingAndPii() {
  return (
    <>
      <h2>GET 응답 캐시</h2>
      <p>
        API의 캐시 유지 시간이 0보다 크면 게이트웨이는 <code>GET</code> 요청에 대한 <code>200</code>{' '}
        응답을 Redis에 저장합니다. 저장한 응답은 경로, 쿼리 문자열, 헤더가 같은 요청에 대해 조직의
        어느 키에나 반환됩니다. <code>User-Agent</code>처럼 내용을 바꾸지 않는 헤더는 비교하지
        않습니다.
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
            <td>백엔드를 호출했지만 아래 이유 중 하나로 아무것도 캐시하지 않음</td>
          </tr>
        </tbody>
      </table>
      <p>다음 경우에는 응답을 캐시하지 않습니다.</p>
      <ul>
        <li>API의 캐시가 꺼져 있거나 메서드가 GET이 아닌 경우</li>
        <li>
          요청에 <code>Authorization</code>, <code>Cookie</code>, <code>Range</code>,{' '}
          <code>Cache-Control</code>, <code>Pragma</code> 또는 <code>If-None-Match</code> 같은 조건
          헤더가 있는 경우
        </li>
        <li>
          백엔드가 <code>Set-Cookie</code>, <code>Cache-Control</code>, <code>Expires</code>를
          보내거나, <code>Vary</code>에 <code>Accept</code>, <code>Accept-Language</code>,{' '}
          <code>Accept-Encoding</code> 이외의 값이 있는 경우
        </li>
        <li>
          응답이 <code>200</code>이 아니거나, 압축되었거나, 1MB를 넘거나, JSON·텍스트·XML이 아닌
          경우
        </li>
      </ul>
      <p>
        캐시에서 반환한 요청도 요청 한도에 포함되며, 다른 성공한 호출과 똑같이 과금됩니다. API 설정
        변경은 즉시 적용되며, 이미 캐시된 응답은 설정한 유지 시간이 지나면 만료됩니다.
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
              <code>0912345678</code>(<code>+84</code> 형식 포함)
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
        <code>***</code>로 바뀝니다. 그 필드가 객체나 목록이면 안의 모든 값이 가려집니다. 1MB까지의
        JSON과 일반 텍스트만 마스킹할 수 있습니다. 다른 형식의 응답은 백엔드가 보내는 HTML 오류
        페이지까지 포함해 <code>PII_INSPECTION_REQUIRED</code>로 거부됩니다.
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
    403,
    'ORGANIZATION_SUSPENDED',
    '플랫폼이 이 조직을 정지했습니다. 조직의 소유자가 콘솔 알림에서 이유를 확인할 수 있습니다.',
  ],
  [
    404,
    'GATEWAY_ROUTE_NOT_FOUND',
    '조직 또는 API 슬러그가 잘못되었거나 API가 일시 중지되었습니다.',
  ],
  [413, 'PAYLOAD_TOO_LARGE', '요청 본문이 10MB를 넘습니다.'],
  [429, 'RATE_LIMITED', 'Retry-After 헤더만큼 기다린 뒤 다시 보내세요.'],
  [
    500,
    'INTERNAL_ERROR',
    '게이트웨이 자체의 오류이며, 백엔드가 이미 호출을 처리했을 수 있습니다. GET은 그대로 다시 보내도 되지만, POST는 백엔드가 중복 요청을 구별할 수 있을 때만 다시 보내세요.',
  ],
  [502, 'UPSTREAM_UNAVAILABLE', '백엔드에 연결할 수 없습니다. 잠시 후 다시 시도할 수 있습니다.'],
  [
    502,
    'PII_INSPECTION_REQUIRED',
    '마스킹할 응답이 올바른 UTF-8 JSON 또는 일반 텍스트가 아닙니다.',
  ],
  [502, 'UPSTREAM_BLOCKED', '백엔드가 금지된 내부 주소를 가리킵니다.'],
  [502, 'UPSTREAM_RESPONSE_TOO_LARGE', '마스킹할 응답이 1MB를 넘습니다.'],
  [
    503,
    'SERVICE_UNAVAILABLE',
    '게이트웨이가 지금 한도를 확인할 수 없어 백엔드를 호출하지 않았습니다. 몇 초 뒤 다시 시도하세요.',
  ],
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
        으로 반환됩니다. 문구는 <code>Accept-Language</code> 헤더의 언어(<code>vi</code>,{' '}
        <code>en</code>, <code>ja</code>, <code>ko</code>, <code>zh</code>)로 나오며, 헤더가 없으면
        베트남어입니다.
      </p>
      <p>
        백엔드가 반환한 오류는 그대로 전달됩니다. 예외는 PII 마스킹을 켠 엔드포인트로, 마스킹할 수
        없는 응답은 <code>PII_INSPECTION_REQUIRED</code>가 됩니다.
      </p>
      <CodeBlock label="Accept-Language: ko" code={problemSample('요청 한도를 초과했습니다')} />
      <p>
        <code>detail</code> 문구가 아니라 <code>code</code> 필드로 분기하세요. 오류를 보고할 때는
        응답의 <code>X-Request-Id</code> 헤더를 함께 보내세요. 콘솔의 트레이스에서 그 호출을 찾을 수
        있습니다.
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

function Webhooks() {
  return (
    <>
      <p>
        웹훅은 조직에서 일어난 일을 여러분의 서버에 알려 주므로 계속 물어볼 필요가 없습니다.
        콘솔에서 <strong>웹훅</strong>을 열고 <code>https://</code>로 시작하는 주소를 입력한 뒤
        이벤트를 고릅니다. 서명 시크릿 <code>whsec_…</code>은 한 번만 표시되므로 서버가 읽을 수 있는
        곳에 저장하세요.
      </p>
      <h2>이벤트</h2>
      <table>
        <thead>
          <tr>
            <th>이벤트</th>
            <th>보내는 시점</th>
            <th>data의 필드</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>invoice.issued</code>
            </td>
            <td>월 청구서가 발행됨</td>
            <td>invoiceId, invoiceNumber, periodStart, periodEnd, amountUsd, amountVnd</td>
          </tr>
          <tr>
            <td>
              <code>invoice.paid</code>
            </td>
            <td>청구서가 결제됨</td>
            <td>invoiceId, invoiceNumber, amountUsd, paidVnd, transactionReference</td>
          </tr>
          <tr>
            <td>
              <code>invoice.cancelled</code>
            </td>
            <td>미결제 청구서가 취소됨</td>
            <td>invoiceId, invoiceNumber, reason</td>
          </tr>
          <tr>
            <td>
              <code>subscription.created</code>
            </td>
            <td>조직이 요금제를 구매함</td>
            <td>subscriptionId, productCode, planType</td>
          </tr>
          <tr>
            <td>
              <code>subscription.cancelled</code>
            </td>
            <td>요금제가 종료됨(다른 요금제로 바뀐 경우 포함)</td>
            <td>subscriptionId, productCode</td>
          </tr>
          <tr>
            <td>
              <code>usage.alert</code>
            </td>
            <td>사용량이 설정한 기준에 도달함(기준마다 한 달에 한 번)</td>
            <td>percent, used, quota, threshold</td>
          </tr>
          <tr>
            <td>
              <code>webhook.ping</code>
            </td>
            <td>
              <strong>테스트 전송</strong>을 누름
            </td>
            <td>endpointId</td>
          </tr>
        </tbody>
      </table>
      <h2>요청 내용</h2>
      <p>
        모든 이벤트는 JSON 본문을 담은 <code>POST</code>입니다. 여기서는 읽기 쉽게 줄을 나눴지만
        실제 본문은 한 줄입니다. <code>createdAt</code>은 이벤트가 일어난 시각입니다.
      </p>
      <CodeBlock label="invoice.paid" code={WEBHOOK_REQUEST_SAMPLE} />
      <h2>서명 검증하기</h2>
      <p>
        누구나 여러분의 주소로 요청을 보낼 수 있으므로, 본문을 믿기 전에{' '}
        <code>X-Webhook-Signature</code>를 확인하세요. <code>t</code>는 보낸 시각(초)이고,{' '}
        <code>v1</code>은 <code>t</code>, 마침표, 원본 본문을 이어 붙인 값의 HMAC-SHA256이며 키는
        시크릿 전체입니다.
      </p>
      <CodeBlock label="Node.js 20+" code={VERIFY_WEBHOOK_SAMPLE} />
      <p>
        본문은 받은 그대로 사용하세요. 파싱한 뒤 다시 쓴 본문은 바이트가 달라져 검증에 실패합니다.
        Express에서는 <code>express.raw()</code>, Next.js 라우트에서는{' '}
        <code>await request.text()</code>로 읽으세요. 검증에 실패하면 400을 반환하세요.
      </p>
      <h2>빠르게 응답하기</h2>
      <p>
        5초 안에 온 2xx 응답은 전달된 것으로 봅니다. 리디렉션을 포함해 그 밖의 모든 경우는
        실패입니다. 이벤트를 저장하고 먼저 응답한 뒤, 오래 걸리는 작업은 나중에 처리하세요.
      </p>
      <h2>재전송</h2>
      <p>
        이벤트는 성공할 때까지 최대 8번 보냅니다. 처음에는 바로, 그다음에는 10초, 1분, 5분, 30분,
        2시간, 6시간, 12시간 간격이며 모두 약 21시간입니다. 마지막 시도 후에는 이벤트가 실패로
        표시되고 조직의 소유자에게 알림이 갑니다. 그 뒤에는 콘솔에서 하나씩 또는 실패한 이벤트를
        모두 다시 보낼 수 있습니다. 이벤트는 30일 동안 보관됩니다.
      </p>
      <h2>중복과 순서</h2>
      <ul>
        <li>
          응답이 도중에 사라진 경우처럼 같은 이벤트가 두 번 올 수 있습니다. <code>id</code>는 모든
          시도에서 같으므로, 기억해 두었다가 이미 처리한 이벤트는 건너뛰세요.
        </li>
        <li>
          이벤트는 일어난 순서와 다르게 도착할 수 있습니다. <code>createdAt</code>을 비교하세요.
        </li>
      </ul>
      <h2>일시 중지, 시크릿 교체, 테스트</h2>
      <ul>
        <li>
          <strong>일시 중지:</strong> 일시 중지된 엔드포인트에는 새 이벤트를 보내지 않습니다. 그
          전부터 기다리던 이벤트는 다시 켜면 보냅니다.
        </li>
        <li>
          <strong>시크릿 교체:</strong> 그때부터 보내는 모든 것은 기다리던 이벤트까지 새 시크릿으로
          서명합니다. 서버에 새 시크릿을 넣기 전까지는 평소처럼 요청을 거부하세요. 나중에 다시
          보냅니다.
        </li>
        <li>
          <strong>테스트 전송:</strong> 서명된 <code>webhook.ping</code>을 바로 한 번만 보냅니다.
          주소와 서명 검증을 확인할 때 사용하세요.
        </li>
      </ul>
    </>
  );
}

export const ko: DocBodies = {
  'getting-started': GettingStarted,
  authentication: Authentication,
  'rate-limits': RateLimits,
  'caching-and-pii': CachingAndPii,
  errors: Errors,
  webhooks: Webhooks,
};
