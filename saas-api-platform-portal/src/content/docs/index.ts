/**
 * Table of contents of the developer docs. Kept apart from the page bodies so
 * navigation, metadata and the sitemap can use it without loading any JSX.
 */
export const DOCS = [
  {
    slug: 'getting-started',
    title: 'Bắt đầu trong 5 phút',
    description: 'Đăng ký API của bạn, tạo API key và gọi request đầu tiên qua gateway.',
  },
  {
    slug: 'authentication',
    title: 'Xác thực bằng API key',
    description: 'Header X-API-KEY, phạm vi theo API, danh sách IP và hạn dùng của key.',
  },
  {
    slug: 'rate-limits',
    title: 'Giới hạn tần suất',
    description: 'Token bucket theo từng key và API, các header X-RateLimit và cách xử lý 429.',
  },
  {
    slug: 'caching-and-pii',
    title: 'Cache và che dữ liệu cá nhân',
    description: 'Khi nào phản hồi được cache, header X-Cache và chính sách che PII theo endpoint.',
  },
  {
    slug: 'errors',
    title: 'Mã lỗi',
    description: 'Định dạng lỗi RFC 7807 và danh sách mã lỗi gateway kèm cách xử lý.',
  },
] as const;

export type DocSlug = (typeof DOCS)[number]['slug'];

export function findDoc(slug: string) {
  return DOCS.find((doc) => doc.slug === slug);
}
