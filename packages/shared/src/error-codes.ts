/**
 * Stable error codes the frontend can react to.
 * Kept free of zod so the web bundle can import it without pulling in the schema library.
 */
export const ERROR_CODES = {
  validation: 'VALIDATION_FAILED',
  notFound: 'NOT_FOUND',
  conflict: 'CONFLICT',
  containerOccupied: 'CONTAINER_OCCUPIED',
  codeTaken: 'CODE_TAKEN',
  productInStock: 'PRODUCT_IN_STOCK',
  nothingToUndo: 'NOTHING_TO_UNDO',
  entryClosed: 'ENTRY_CLOSED',
  /** An external service (e.g. Telegram) rejected the stored or entered credentials. */
  credentialsRejected: 'CREDENTIALS_REJECTED',
  /** An external service could not be reached or failed. */
  integrationFailed: 'INTEGRATION_FAILED',
  internal: 'INTERNAL_ERROR',
} as const;

/** Uniform error body of all API responses. */
export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const error = (value as { error: unknown }).error;
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}
