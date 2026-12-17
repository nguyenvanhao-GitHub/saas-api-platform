/** The `{ code, message, timestamp, data }` envelope of every JSON response. */
export interface ApiResponse<T> {
  code: number;
  message: string;
  timestamp: string;
  path?: string;
  correlationId?: string;
  data: T;
  errors?: Record<string, string>;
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
