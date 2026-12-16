import { Prisma } from '@prisma/client';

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

/**
 * Makes Prisma values JSON-friendly: BigInt and Decimal become numbers.
 *
 * JSON.stringify calls a value's toJSON() before the replacer sees it, and
 * Decimal.toJSON() returns a string, so the replacer must look at the original
 * value on the holder (`this[key]`), not at the already converted `value`.
 */
export function normalizeJson<T>(value: T): T {
  return JSON.parse(
    JSON.stringify(value, function (this: Record<string, unknown>, key: string, converted) {
      const original = this[key];
      if (typeof original === 'bigint') return Number(original);
      if (Prisma.Decimal.isDecimal(original)) return original.toNumber();
      return converted;
    }),
  ) as T;
}

export function ok<T>(data: T, message = 'Success', correlationId?: string): ApiResponse<T> {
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
