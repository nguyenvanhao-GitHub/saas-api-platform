import Link from 'next/link';
import { CodeBlock } from '@/components/code-block';
import { config } from '@/lib/config';
import type { DocBodies } from '../index';

const gw = (path: string) => `${config.gatewayOrigin}/gw/acme${path}`;

function GettingStarted() {
  return (
    <>
      <p>
        ゲートウェイは顧客とあなたのバックエンドの間に入ります。バックエンドを一度登録してAPIキーを配布すれば、すべてのリクエストは次のようなアドレスに届きます。
      </p>
      <CodeBlock code={`${config.gatewayOrigin}/gw/{organization}/{api}/{path}`} />
      <h2>1. 組織を作成する</h2>
      <p>
        コンソールで<a href={`${config.consoleUrl}/register`}>アカウントを登録</a>
        します。各アカウントには組織が付き、そのスラッグが<code>/gw/</code>
        の直後のセグメントになります。同僚をOwner、Admin、Developer、Support、Viewerとして招待できます。
      </p>
      <h2>2. アップストリームAPIを登録する</h2>
      <p>
        コンソールで<strong>アップストリームAPI</strong> → <strong>APIを追加</strong>
        を開き、次を入力します。
      </p>
      <ul>
        <li>
          <strong>スラッグ</strong>(例:<code>fx-rates</code>
          ):ゲートウェイパスの2番目のセグメントです。
        </li>
        <li>
          バックエンドの<strong>ベースURL</strong>(例:<code>https://api.example.com/v1</code>
          )。SSRFを防ぐため、内部アドレス(127.0.0.1、10.x、169.254.x…)は拒否されます。
        </li>
        <li>
          このAPIの<strong>タイムアウト</strong>、<strong>GETキャッシュの保持時間</strong>、
          <strong>1分あたりのリクエスト数</strong>の上限。
        </li>
      </ul>
      <h2>3. APIキーを作成する</h2>
      <p>
        <strong>APIキー</strong> → <strong>キーを作成</strong>を開きます。キーは
        <code>sk_live_</code>+32文字の形式で、<strong>一度だけ表示</strong>
        されます。保存されるのはSHA-256ハッシュのみなので、誰も再表示できません。ブラウザのコードではなく、APIを呼び出すバックエンドの環境変数に保管してください。
      </p>
      <h2>4. 最初のリクエストを送る</h2>
      <CodeBlock
        label="Terminal"
        code={`curl -i ${gw('/fx-rates/rates')} \\
  -H "X-API-KEY: $SAAS_API_KEY"`}
      />
      <p>
        <code>/fx-rates</code>
        以降の部分はクエリ文字列も含めてベースURLの後ろに付加されます。レスポンスには
        <code>X-RateLimit-Limit</code>、<code>X-RateLimit-Remaining</code>、<code>X-Cache</code>
        が追加されます。バックエンドは<code>X-Forwarded-For</code>(クライアントの実IP)、
        <code>X-Request-Id</code>、<code>X-Gateway-Organization</code>を受け取ります。
        <code>X-API-KEY</code>ヘッダーとCookieは転送されません。
      </p>
      <p>
        次に、<Link href="/ja/docs/rate-limits">レート制限</Link>と
        <Link href="/ja/docs/errors">エラーコード</Link>
        を読んで、拒否された場合をクライアントで正しく処理できるようにしましょう。
      </p>
    </>
  );
}

function Authentication() {
  return (
    <>
      <p>
        ゲートウェイへのすべてのリクエストには<code>X-API-KEY</code>
        ヘッダーが必要です。キーは1つの組織に属し、その組織のAPIでのみ使えます。
      </p>
      <CodeBlock code={`X-API-KEY: sk_live_7Qh2...`} />
      <h2>ゲートウェイが確認すること</h2>
      <ol>
        <li>キーの形式が正しく、存在すること(SHA-256ハッシュが一致すること)。</li>
        <li>
          キーが有効で、パスの組織に属していること。別の組織のキーは存在しないものとして扱われます。
        </li>
        <li>有効期限を設定した場合、期限が切れていないこと。</li>
        <li>
          呼び出すAPIがキーの<strong>範囲</strong>
          内にあること。範囲のないキーは組織のすべてのAPIを呼び出せます。
        </li>
        <li>
          キーに<strong>IP許可リスト</strong>(CIDR、例:<code>203.0.113.0/24</code>
          )がある場合、クライアントIPがその中にあること。
        </li>
      </ol>
      <h2>認証エラー</h2>
      <table>
        <thead>
          <tr>
            <th>HTTP</th>
            <th>コード</th>
            <th>原因</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_MISSING</code>
            </td>
            <td>X-API-KEYヘッダーがない</td>
          </tr>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_INVALID</code>
            </td>
            <td>キーが誤っている、または失効・一時停止・別組織のキー</td>
          </tr>
          <tr>
            <td>401</td>
            <td>
              <code>API_KEY_EXPIRED</code>
            </td>
            <td>キーの有効期限が切れている</td>
          </tr>
          <tr>
            <td>403</td>
            <td>
              <code>API_KEY_SCOPE</code>
            </td>
            <td>このキーではこのAPIを呼び出せない</td>
          </tr>
          <tr>
            <td>403</td>
            <td>
              <code>API_KEY_IP_NOT_ALLOWED</code>
            </td>
            <td>クライアントIPがキーの許可リストにない</td>
          </tr>
        </tbody>
      </table>
      <h2>推奨される使い方</h2>
      <ul>
        <li>
          環境(staging、production)ごとに1つのキーを使い、失効させても他に影響しないようにします。
        </li>
        <li>サーバー用キーは範囲とIPを絞り、漏えいが疑われたらすぐに失効させます。</li>
        <li>
          ブラウザからゲートウェイを呼び出さないでください。キーがページのソースに見えてしまいます。
        </li>
      </ul>
    </>
  );
}

function RateLimits() {
  return (
    <>
      <p>
        制限は<strong>(APIキー, API)</strong>
        の組ごとに、Redis上でアトミックに動くトークンバケットで適用されるため、多数のリクエストが同時に届いても正しく機能します。キーの制限とAPIの制限のうち厳しい方が適用されます。
      </p>
      <h2>すべてのレスポンスに付くヘッダー</h2>
      <table>
        <thead>
          <tr>
            <th>ヘッダー</th>
            <th>意味</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>X-RateLimit-Limit</code>
            </td>
            <td>1分あたりの最大リクエスト数</td>
          </tr>
          <tr>
            <td>
              <code>X-RateLimit-Remaining</code>
            </td>
            <td>現時点で残っているリクエスト数</td>
          </tr>
          <tr>
            <td>
              <code>Retry-After</code>
            </td>
            <td>拒否されたときのみ:待つべき秒数</td>
          </tr>
        </tbody>
      </table>
      <p>
        トークンは毎分リセットされるのではなく一定の速度で補充されるため、クライアントは次の分まで待つのではなく、
        <code>Retry-After</code>の秒数だけ待ってください。
      </p>
      <h2>クライアントでの429の処理</h2>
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
      <h2>GETレスポンスのキャッシュ</h2>
      <p>
        APIのキャッシュ保持時間が0より大きい場合、ゲートウェイは<code>GET</code>リクエストへの
        <code>200</code>
        レスポンスを、パスとクエリ文字列をキーとしてRedisに保存します。キャッシュされるのは、圧縮されておらず1MB未満のJSON・テキスト・XMLのレスポンスだけです。
      </p>
      <table>
        <thead>
          <tr>
            <th>X-Cache</th>
            <th>意味</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>HIT</code>
            </td>
            <td>キャッシュから返された。バックエンドはリクエストを受け取っていない</td>
          </tr>
          <tr>
            <td>
              <code>MISS</code>
            </td>
            <td>バックエンドを呼び出し、次回のためにレスポンスをキャッシュした</td>
          </tr>
          <tr>
            <td>
              <code>BYPASS</code>
            </td>
            <td>キャッシュしない(GET以外のメソッド、キャッシュ無効、バイナリのレスポンス)</td>
          </tr>
        </tbody>
      </table>
      <p>
        キャッシュから返したリクエストもレート制限に数えられます。APIの設定変更はすぐに反映され、すでにキャッシュされたレスポンスは設定した保持時間が過ぎると消えます。
      </p>
      <h2>個人データ(PII)のマスキング</h2>
      <p>
        APIに<strong>エンドポイントポリシー</strong>
        を作成し、PIIマスキングを有効にします。ゲートウェイはクライアントに返す前にレスポンス内のデータをマスクします。
      </p>
      <table>
        <thead>
          <tr>
            <th>種類</th>
            <th>変換前</th>
            <th>変換後</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>メールアドレス</td>
            <td>
              <code>nguyenvanan@gmail.com</code>
            </td>
            <td>
              <code>ng***@gmail.com</code>
            </td>
          </tr>
          <tr>
            <td>ベトナムの電話番号</td>
            <td>
              <code>0912345678</code>
            </td>
            <td>
              <code>0912****78</code>
            </td>
          </tr>
          <tr>
            <td>カード番号(13〜19桁)</td>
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
        <code>password</code>、<code>token</code>、<code>address</code>
        など機密性の高い名前のフィールドは<code>***</code>
        に置き換えられます。フィールドがオブジェクトやリストの場合は、その中のすべての値が隠されます。マスクできるのはJSONとプレーンテキストだけで、それ以外のレスポンスは
        <code>PII_INSPECTION_REQUIRED</code>で拒否されます。
      </p>
      <h2>ポリシーのパターン</h2>
      <ul>
        <li>
          <code>*</code>はちょうど1つのパスセグメントに一致します:<code>/customers/*</code>は
          <code>/customers/42</code>に一致します。
        </li>
        <li>
          <code>**</code>はそれ以降のすべてに一致します:<code>/customers/**</code>は
          <code>/customers/42/orders</code>にも一致します。
        </li>
        <li>
          メソッド<code>*</code>
          はすべてのメソッドに適用されます。複数のポリシーが一致した場合、パスの範囲が最も狭いもの、次にメソッドが具体的なものが優先されます。
        </li>
        <li>
          大文字と小文字は区別されません:<code>/Customers/42</code>も<code>/customers/*</code>
          に一致します。
        </li>
      </ul>
    </>
  );
}

const ERRORS: Array<[number, string, string]> = [
  [
    400,
    'INVALID_PATH',
    'パスに `..` または不正な文字が含まれています。クライアントのURLを修正してください。',
  ],
  [
    401,
    'API_KEY_MISSING / INVALID / EXPIRED',
    '「APIキーによる認証」を参照してください。自動で再試行しないでください。',
  ],
  [403, 'IP_BLOCKED', '組織またはプラットフォームのファイアウォールでIPがブロックされています。'],
  [
    403,
    'API_KEY_SCOPE / API_KEY_IP_NOT_ALLOWED',
    'このキーではこのAPIまたはIPが許可されていません。',
  ],
  [404, 'GATEWAY_ROUTE_NOT_FOUND', '組織またはAPIのスラッグが誤っているか、APIが一時停止中です。'],
  [413, 'PAYLOAD_TOO_LARGE', 'リクエストボディが10MBを超えています。'],
  [429, 'RATE_LIMITED', 'Retry-Afterヘッダーの秒数だけ待ってから再送してください。'],
  [502, 'UPSTREAM_UNAVAILABLE', 'バックエンドに接続できません。しばらくしてから再試行できます。'],
  [
    502,
    'PII_INSPECTION_REQUIRED',
    'マスキングするレスポンスが有効なUTF-8のJSONまたはプレーンテキストではありません。',
  ],
  [502, 'UPSTREAM_BLOCKED', 'バックエンドが禁止された内部アドレスを指しています。'],
  [
    502,
    'UPSTREAM_RESPONSE_TOO_LARGE',
    'マスキングまたはキャッシュするレスポンスが1MBを超えています。',
  ],
  [
    503,
    'UPSTREAM_CIRCUIT_OPEN',
    'バックエンドが連続して失敗したため一時的に停止しています。Retry-Afterの秒数だけ待ってください。',
  ],
  [504, 'UPSTREAM_TIMEOUT', 'バックエンドがAPIのタイムアウト内に応答しませんでした。'],
];

function Errors() {
  return (
    <>
      <p>
        ゲートウェイが返すエラーは<a href="https://www.rfc-editor.org/rfc/rfc9457">RFC 9457</a>
        (problem details、RFC 7807の後継)に従い、<code>Content-Type: application/problem+json</code>
        で、<code>Accept-Language</code>
        ヘッダーの言語で返されます。バックエンドが返したエラーはそのまま転送されます。
      </p>
      <CodeBlock
        label="HTTP 429"
        code={`{
  "type": "about:blank",
  "title": "Too Many Requests",
  "status": 429,
  "detail": "レート制限を超えました",
  "code": "RATE_LIMITED",
  "instance": "/gw/acme/fx-rates/rates",
  "correlationId": "5f0c…",
  "timestamp": "2026-12-16T08:00:00.000Z"
}`}
      />
      <p>
        分岐には<code>detail</code>の文言ではなく<code>code</code>
        フィールドを使ってください。運用チームにエラーを報告するときは<code>correlationId</code>
        を添えてください。
      </p>
      <h2>エラーコード一覧</h2>
      <table>
        <thead>
          <tr>
            <th>HTTP</th>
            <th>コード</th>
            <th>意味と対処方法</th>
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

export const ja: DocBodies = {
  'getting-started': GettingStarted,
  authentication: Authentication,
  'rate-limits': RateLimits,
  'caching-and-pii': CachingAndPii,
  errors: Errors,
};
