export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  hasNext: boolean;
  nextCursor?: string | null;
}

export interface ApiSuccessResponse<T = unknown> {
  status: 'success';
  message?: string;
  data: T;
  meta: {
    timestamp: string;
    pagination?: PaginationMeta;
  };
}

export interface ApiErrorResponse {
  status: 'error';
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export interface PaginatedPayload<T> {
  items: T[];
  pagination: PaginationMeta;
  message?: string;
}

export function isPaginatedPayload(value: unknown): value is PaginatedPayload<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'items' in value &&
    'pagination' in value &&
    Array.isArray((value as PaginatedPayload<unknown>).items)
  );
}

export interface ServiceResultWithMessage<T> {
  __withMessage: true;
  message: string;
  data: T;
}

export function withMessage<T>(data: T, message: string): ServiceResultWithMessage<T> {
  return { __withMessage: true, message, data };
}

export function isServiceResultWithMessage(
  value: unknown,
): value is ServiceResultWithMessage<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    '__withMessage' in value &&
    (value as ServiceResultWithMessage<unknown>).__withMessage === true
  );
}
