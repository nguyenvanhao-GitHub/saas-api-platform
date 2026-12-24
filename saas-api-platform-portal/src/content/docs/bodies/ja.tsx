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
        ゲートウェイは顧客とあなたのバックエンドの間に入ります。バックエンドを一度登録してAPIキーを配布すれば、すべてのリクエストは次のようなアドレスに届きます。
      </p>
      <CodeBlock code={`${config.gatewayOrigin}/gw/{organization}/{api}/{path}`} />
      <h2>1. 組織を作成する</h2>
      <p>
        コンソールで<a href={consoleLink('register', 'ja')}>アカウントを登録</a>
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
          )。<code>https://</code>
          で始まる必要があります。SSRFを防ぐため、内部アドレス(127.0.0.1、10.x、169.254.x…)は拒否されます。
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
        <code>X-RateLimit-Limit</code>、<code>X-RateLimit-Remaining</code>、<code>X-Cache</code>、
        <code>X-Request-Id</code>が追加されます。バックエンドは<code>X-Forwarded-For</code>
        (クライアントの実IP)、同じ<code>X-Request-Id</code>、<code>X-Gateway-Organization</code>
        を受け取ります。Cookieはゲートウェイを通りません。<code>X-API-KEY</code>と
        <code>Cookie</code>ヘッダーはバックエンドに送られず、<code>Set-Cookie</code>
        はバックエンドのレスポンスから削除されます。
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
        すべてのリクエストは2つの制限を通ります。どちらもRedis上でアトミックに動くトークンバケットなので、多数のリクエストが同時に届いても正しく機能します。
      </p>
      <ul>
        <li>
          <strong>キーとAPI。</strong>
          (APIキー,
          API)の組ごとに、キーの制限とAPIの制限のうち厳しい方が適用されます。新しいキーは1分あたり60リクエスト、新しいAPIは600リクエストから始まり、どちらもコンソールで変更できます。
        </li>
        <li>
          <strong>プラン。</strong>
          プランの1分あたりのリクエスト数は、組織のすべてのキーとすべてのAPIを合わせて数えます。プランがない場合、この制限はありません。
        </li>
      </ul>
      <p>
        そのため、1分あたり600リクエストのプランでも、新しいキーの60は上がりません。キーごとに、クライアントが必要とする上限を設定してください。
      </p>
      <h2>レート制限のヘッダー</h2>
      <p>
        キーが受け付けられると、エラーを含むすべてのレスポンスに2つの<code>X-RateLimit</code>
        ヘッダーが付きます。値は残りのリクエストが最も少ない制限のもので、プランの制限の場合もあります。401、403、404、
        <code>INTERNAL_ERROR</code>、<code>SERVICE_UNAVAILABLE</code>
        のレスポンスには付かないため、ヘッダーがないことを0とみなさないでください。
      </p>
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
            <td>
              <code>RATE_LIMITED</code>と<code>UPSTREAM_CIRCUIT_OPEN</code>のときのみ:待つべき秒数
            </td>
          </tr>
        </tbody>
      </table>
      <p>
        トークンは毎分リセットされるのではなく一定の速度で補充されるため、クライアントは次の分まで待つのではなく、
        <code>Retry-After</code>の秒数だけ待ってください。
      </p>
      <h2>クライアントでの429と503の処理</h2>
      <p>
        <code>RATE_LIMITED</code>と<code>UPSTREAM_CIRCUIT_OPEN</code>
        では、ゲートウェイはバックエンドを呼び出す前に拒否します。そのため<code>POST</code>
        でも安全に再送できます。
      </p>
      <CodeBlock label="Node.js 20+" code={CALL_GATEWAY_SAMPLE} />
      <h2>課金の対象</h2>
      <p>
        課金されるのは、2xxのレスポンスが最後まで届いた呼び出しだけです。キャッシュから返したレスポンスも含みます。拒否された呼び出しや失敗した呼び出しは無料です。従量プランと段階プランは月1,000回の呼び出しを含み、固定プランはすべての呼び出しを含みます。月の区切りはUTCです。
      </p>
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
        レスポンスをRedisに保存します。保存したレスポンスは、パス、クエリ文字列、ヘッダーが同じリクエストに対して、組織のどのキーにも返されます。
        <code>User-Agent</code>のように内容を変えないヘッダーは比較しません。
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
            <td>バックエンドを呼び出したが、下記のいずれかの理由で何もキャッシュしなかった</td>
          </tr>
        </tbody>
      </table>
      <p>次の場合、レスポンスはキャッシュされません。</p>
      <ul>
        <li>APIのキャッシュが無効、またはメソッドがGETではない。</li>
        <li>
          リクエストに<code>Authorization</code>、<code>Cookie</code>、<code>Range</code>、
          <code>Cache-Control</code>、<code>Pragma</code>、または<code>If-None-Match</code>
          などの条件付きヘッダーがある。
        </li>
        <li>
          バックエンドが<code>Set-Cookie</code>、<code>Cache-Control</code>、<code>Expires</code>
          を返す、または<code>Vary</code>に<code>Accept</code>、<code>Accept-Language</code>、
          <code>Accept-Encoding</code>以外の値がある。
        </li>
        <li>
          レスポンスが<code>200</code>
          ではない、圧縮されている、1MBを超えている、またはJSON・テキスト・XMLではない。
        </li>
      </ul>
      <p>
        キャッシュから返したリクエストもレート制限に数えられ、ほかの成功した呼び出しと同じように課金されます。APIの設定変更はすぐに反映され、すでにキャッシュされたレスポンスは設定した保持時間が過ぎると消えます。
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
              <code>0912345678</code>(<code>+84</code>の形式も対象)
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
        に置き換えられます。フィールドがオブジェクトやリストの場合は、その中のすべての値が隠されます。マスクできるのは1MBまでのJSONとプレーンテキストだけです。それ以外のレスポンスは、バックエンドが返すHTMLのエラーページも含めて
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
  [
    403,
    'ORGANIZATION_SUSPENDED',
    'プラットフォームがこの組織を停止しました。組織のオーナーはコンソールの通知で理由を確認できます。',
  ],
  [404, 'GATEWAY_ROUTE_NOT_FOUND', '組織またはAPIのスラッグが誤っているか、APIが一時停止中です。'],
  [413, 'PAYLOAD_TOO_LARGE', 'リクエストボディが10MBを超えています。'],
  [429, 'RATE_LIMITED', 'Retry-Afterヘッダーの秒数だけ待ってから再送してください。'],
  [
    500,
    'INTERNAL_ERROR',
    'ゲートウェイ自体のエラーです。バックエンドがすでに処理を終えている可能性があります。GETはそのまま再送できますが、POSTはバックエンドが重複を判別できる場合だけ再送してください。',
  ],
  [502, 'UPSTREAM_UNAVAILABLE', 'バックエンドに接続できません。しばらくしてから再試行できます。'],
  [
    502,
    'PII_INSPECTION_REQUIRED',
    'マスキングするレスポンスが有効なUTF-8のJSONまたはプレーンテキストではありません。',
  ],
  [502, 'UPSTREAM_BLOCKED', 'バックエンドが禁止された内部アドレスを指しています。'],
  [502, 'UPSTREAM_RESPONSE_TOO_LARGE', 'マスキングするレスポンスが1MBを超えています。'],
  [
    503,
    'SERVICE_UNAVAILABLE',
    'ゲートウェイが一時的に制限を確認できず、バックエンドを呼び出していません。数秒後に再試行してください。',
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
        で返されます。文章は<code>Accept-Language</code>ヘッダーの言語(<code>vi</code>、
        <code>en</code>、<code>ja</code>、<code>ko</code>、<code>zh</code>
        )になり、ヘッダーがない場合はベトナム語です。
      </p>
      <p>
        バックエンドが返したエラーはそのまま転送されます。例外はPIIマスキングを有効にしたエンドポイントで、マスクできないレスポンスは
        <code>PII_INSPECTION_REQUIRED</code>になります。
      </p>
      <CodeBlock label="Accept-Language: ja" code={problemSample('レート制限を超えました')} />
      <p>
        分岐には<code>detail</code>の文言ではなく<code>code</code>
        フィールドを使ってください。エラーを報告するときは、レスポンスの<code>X-Request-Id</code>
        ヘッダーを添えてください。コンソールのトレースでその呼び出しを見つけられます。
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

function Webhooks() {
  return (
    <>
      <p>
        Webhookは、組織で起きたことをあなたのサーバーに知らせます。何度も問い合わせる必要はありません。コンソールで
        <strong>Webhook</strong>を開き、<code>https://</code>
        で始まるアドレスを入力してイベントを選びます。署名シークレット<code>whsec_…</code>
        は一度だけ表示されるので、サーバーから読める場所に保管してください。
      </p>
      <h2>イベント</h2>
      <table>
        <thead>
          <tr>
            <th>イベント</th>
            <th>送信されるとき</th>
            <th>dataのフィールド</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>invoice.issued</code>
            </td>
            <td>月の請求書が発行された</td>
            <td>invoiceId, invoiceNumber, periodStart, periodEnd, amountUsd, amountVnd</td>
          </tr>
          <tr>
            <td>
              <code>invoice.paid</code>
            </td>
            <td>請求書が支払われた</td>
            <td>invoiceId, invoiceNumber, amountUsd, paidVnd, transactionReference</td>
          </tr>
          <tr>
            <td>
              <code>invoice.cancelled</code>
            </td>
            <td>未払いの請求書が取り消された</td>
            <td>invoiceId, invoiceNumber, reason</td>
          </tr>
          <tr>
            <td>
              <code>subscription.created</code>
            </td>
            <td>組織がプランを購入した</td>
            <td>subscriptionId, productCode, planType</td>
          </tr>
          <tr>
            <td>
              <code>subscription.cancelled</code>
            </td>
            <td>プランが終了した(別のプランに替わった場合を含む)</td>
            <td>subscriptionId, productCode</td>
          </tr>
          <tr>
            <td>
              <code>usage.alert</code>
            </td>
            <td>利用量が設定したしきい値に達した(しきい値ごとに月1回)</td>
            <td>percent, used, quota, threshold</td>
          </tr>
          <tr>
            <td>
              <code>webhook.ping</code>
            </td>
            <td>
              <strong>テスト送信</strong>を押した
            </td>
            <td>endpointId</td>
          </tr>
        </tbody>
      </table>
      <h2>リクエストの内容</h2>
      <p>
        各イベントはJSONボディの<code>POST</code>
        です。ここでは読みやすく整形していますが、実際のボディは1行です。<code>createdAt</code>
        はイベントが起きた時刻です。
      </p>
      <CodeBlock label="invoice.paid" code={WEBHOOK_REQUEST_SAMPLE} />
      <h2>署名を検証する</h2>
      <p>
        あなたのアドレスには誰でもリクエストを送れます。ボディを信頼する前に
        <code>X-Webhook-Signature</code>を確認してください。<code>t</code>は送信時刻(秒)、
        <code>v1</code>は<code>t</code>
        、ピリオド、生のボディをつなげたもののHMAC-SHA256で、キーはシークレット全体です。
      </p>
      <CodeBlock label="Node.js 20+" code={VERIFY_WEBHOOK_SAMPLE} />
      <p>
        ボディは届いたままの形で使ってください。解析してから書き直したボディはバイト列が変わり、検証に失敗します。Expressでは
        <code>express.raw()</code>、Next.jsのルートでは<code>await request.text()</code>
        で読み取ります。検証に失敗したら400を返してください。
      </p>
      <h2>すぐに応答する</h2>
      <p>
        5秒以内の2xxレスポンスは配信成功とみなされます。リダイレクトを含め、それ以外は失敗です。イベントを保存して応答し、時間のかかる処理はその後で行ってください。
      </p>
      <h2>再送</h2>
      <p>
        イベントは成功するまで最大8回送信されます。最初はすぐに、その後は10秒、1分、5分、30分、2時間、6時間、12時間の間隔で、合計で約21時間です。最後の試行の後、イベントは失敗として記録され、組織のオーナーに通知されます。その後はコンソールから、1件ずつ、または失敗したものをまとめて再送できます。イベントは30日間保存されます。
      </p>
      <h2>重複と順序</h2>
      <ul>
        <li>
          応答が途中で失われた場合など、同じイベントが2回届くことがあります。<code>id</code>
          はどの試行でも同じです。記録しておき、処理済みのイベントは無視してください。
        </li>
        <li>
          イベントは起きた順に届くとは限りません。<code>createdAt</code>を比較してください。
        </li>
      </ul>
      <h2>一時停止、シークレットの更新、テスト</h2>
      <ul>
        <li>
          <strong>一時停止:</strong>
          一時停止中のエンドポイントには新しいイベントは送られません。それ以前から待っていたイベントは、再び有効にすると送信されます。
        </li>
        <li>
          <strong>シークレットを更新:</strong>
          更新後に送信されるものは、待機中のイベントも含めて新しいシークレットで署名されます。サーバーに新しいシークレットを設定するまでは、通常どおりリクエストを拒否してください。後で再送されます。
        </li>
        <li>
          <strong>テスト送信:</strong>署名付きの<code>webhook.ping</code>
          を1回だけすぐに送ります。アドレスと署名の検証を確認するために使ってください。
        </li>
      </ul>
    </>
  );
}

export const ja: DocBodies = {
  'getting-started': GettingStarted,
  authentication: Authentication,
  'rate-limits': RateLimits,
  'caching-and-pii': CachingAndPii,
  errors: Errors,
  webhooks: Webhooks,
};
