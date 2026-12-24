import type { ReactNode } from 'react';
import type { Locale } from '@/i18n/locales';

/** Developer doc pages, in reading order. */
export const DOC_SLUGS = [
  'getting-started',
  'authentication',
  'rate-limits',
  'caching-and-pii',
  'errors',
  'webhooks',
] as const;
export type DocSlug = (typeof DOC_SLUGS)[number];
export type DocBodies = Record<DocSlug, () => ReactNode>;

export interface DocMeta {
  slug: DocSlug;
  title: string;
  description: string;
}

/**
 * Titles and descriptions of the docs, kept apart from the page bodies so
 * navigation, metadata and the sitemap can use them without loading any JSX.
 */
const META: Record<Locale, Record<DocSlug, Omit<DocMeta, 'slug'>>> = {
  vi: {
    'getting-started': {
      title: 'Bắt đầu trong 5 phút',
      description: 'Đăng ký API của bạn, tạo API key và gọi request đầu tiên qua gateway.',
    },
    authentication: {
      title: 'Xác thực bằng API key',
      description: 'Header X-API-KEY, phạm vi theo API, danh sách IP và hạn dùng của key.',
    },
    'rate-limits': {
      title: 'Giới hạn tần suất',
      description:
        'Giới hạn của key, của API và của gói; các header X-RateLimit và cách xử lý 429.',
    },
    'caching-and-pii': {
      title: 'Cache và che dữ liệu cá nhân',
      description:
        'Khi nào phản hồi được cache, header X-Cache và chính sách che PII theo endpoint.',
    },
    errors: {
      title: 'Mã lỗi',
      description: 'Định dạng lỗi RFC 9457 và danh sách mã lỗi gateway kèm cách xử lý.',
    },
    webhooks: {
      title: 'Webhook',
      description: 'Nhận sự kiện của tổ chức tại máy chủ của bạn, xác minh chữ ký và gửi lại.',
    },
  },
  en: {
    'getting-started': {
      title: 'Get started in 5 minutes',
      description:
        'Register your API, create an API key and send your first request through the gateway.',
    },
    authentication: {
      title: 'API key authentication',
      description: 'The X-API-KEY header, API scopes, IP allow lists and key expiry.',
    },
    'rate-limits': {
      title: 'Rate limits',
      description:
        'The limits of a key, an API and a plan, the X-RateLimit headers and how to handle 429.',
    },
    'caching-and-pii': {
      title: 'Caching and personal data masking',
      description:
        'When responses are cached, the X-Cache header and per-endpoint PII masking policies.',
    },
    errors: {
      title: 'Error codes',
      description:
        'The RFC 9457 error format and the list of gateway error codes, with what to do.',
    },
    webhooks: {
      title: 'Webhooks',
      description:
        'Receive events of your organization on your own server, verify the signature, and retries.',
    },
  },
  ja: {
    'getting-started': {
      title: '5分で始める',
      description: 'APIを登録し、APIキーを作成して、ゲートウェイ経由で最初のリクエストを送ります。',
    },
    authentication: {
      title: 'APIキーによる認証',
      description: 'X-API-KEYヘッダー、APIごとの範囲、IP許可リスト、キーの有効期限。',
    },
    'rate-limits': {
      title: 'レート制限',
      description: 'キー、API、プランの上限、X-RateLimitヘッダー、429への対処。',
    },
    'caching-and-pii': {
      title: 'キャッシュと個人データのマスキング',
      description:
        'レスポンスがキャッシュされる条件、X-Cacheヘッダー、エンドポイントごとのPIIマスキング。',
    },
    errors: {
      title: 'エラーコード',
      description: 'RFC 9457のエラー形式と、ゲートウェイのエラーコード一覧および対処方法。',
    },
    webhooks: {
      title: 'Webhookの受信',
      description: '組織のイベントを自分のサーバーで受け取る方法、署名の検証、再送の仕組み。',
    },
  },
  ko: {
    'getting-started': {
      title: '5분 만에 시작하기',
      description: 'API를 등록하고 API 키를 만든 뒤 게이트웨이로 첫 요청을 보냅니다.',
    },
    authentication: {
      title: 'API 키 인증',
      description: 'X-API-KEY 헤더, API별 범위, IP 허용 목록, 키 만료일.',
    },
    'rate-limits': {
      title: '요청 한도',
      description: '키, API, 요금제의 한도와 X-RateLimit 헤더, 429 처리 방법.',
    },
    'caching-and-pii': {
      title: '캐시와 개인 정보 마스킹',
      description: '응답이 캐시되는 경우, X-Cache 헤더, 엔드포인트별 PII 마스킹 정책.',
    },
    errors: {
      title: '오류 코드',
      description: 'RFC 9457 오류 형식과 게이트웨이 오류 코드 목록, 대처 방법.',
    },
    webhooks: {
      title: '웹훅',
      description: '조직의 이벤트를 자신의 서버에서 받는 방법, 서명 검증, 재전송.',
    },
  },
  zh: {
    'getting-started': {
      title: '5 分钟入门',
      description: '注册你的 API，创建 API 密钥，并通过网关发送第一个请求。',
    },
    authentication: {
      title: 'API 密钥认证',
      description: 'X-API-KEY 请求头、按 API 的范围、IP 白名单和密钥有效期。',
    },
    'rate-limits': {
      title: '频率限制',
      description: '密钥、API 和套餐的上限，X-RateLimit 响应头以及如何处理 429。',
    },
    'caching-and-pii': {
      title: '缓存与个人数据脱敏',
      description: '响应何时被缓存、X-Cache 响应头以及按端点的 PII 脱敏策略。',
    },
    errors: {
      title: '错误码',
      description: 'RFC 9457 错误格式和网关错误码列表，以及处理方法。',
    },
    webhooks: {
      title: '接收 Webhook',
      description: '在自己的服务器上接收组织的事件、验证签名，以及重发机制。',
    },
  },
};

export function docsFor(lang: Locale): DocMeta[] {
  return DOC_SLUGS.map((slug) => ({ slug, ...META[lang][slug] }));
}

export function findDoc(lang: Locale, slug: string): DocMeta | undefined {
  return docsFor(lang).find((doc) => doc.slug === slug);
}
