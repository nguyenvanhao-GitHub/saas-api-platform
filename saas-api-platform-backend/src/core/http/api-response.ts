export interface ApiResponse<T> {
  code: number;
  message: string;
  timestamp: string;
  path?: string;
  correlationId?: string;
  data: T;
  errors?: unknown;
}

export interface PageResponse<T> {
  content: T[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  isFirst: boolean;
  isLast: boolean;
  hasNext: boolean;
  hasPrevious: boolean;
}

export function normalizeJson<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, (_key, v) => {
      if (typeof v === 'bigint') return Number(v);
      if (v && typeof v === 'object' && typeof v.toNumber === 'function') {
        return v.toNumber();
      }
      return v;
    }),
  ) as T;
}

export function ok<T>(
  data: T,
  message = 'Success',
  correlationId?: string,
): ApiResponse<T> {
  return {
    code: 1000,
    message,
    timestamp: new Date().toISOString(),
    ...(correlationId ? { correlationId } : {}),
    data: normalizeJson(data),
  };
}

export function toPageResponse<T>(
  content: T[],
  totalElements: number,
  pageZeroIndexed: number,
  pageSize: number,
): PageResponse<T> {
  const safePage = Math.max(0, Number(pageZeroIndexed) || 0);
  const safeSize = Math.max(1, Number(pageSize) || 10);
  const totalPages = Math.max(1, Math.ceil(totalElements / safeSize));

  return {
    content: normalizeJson(content),
    pageNumber: safePage + 1,
    pageSize: safeSize,
    totalElements,
    totalPages,
    isFirst: safePage === 0,
    isLast: safePage + 1 >= totalPages,
    hasNext: safePage + 1 < totalPages,
    hasPrevious: safePage > 0,
  };
}
