import { ERROR_CODES } from '@vorratswart/shared/contracts';

/** Domain error with an HTTP status and a stable code for the frontend. */
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class NotFoundError extends AppError {
  constructor(entity: string, id: number | string) {
    super(404, ERROR_CODES.notFound, `${entity} ${id} not found`);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, code: string = ERROR_CODES.conflict, details?: unknown) {
    super(409, code, message, details);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(400, ERROR_CODES.validation, message, details);
  }
}

/** Detects a unique index violation in MariaDB (ER_DUP_ENTRY). */
export function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === 'ER_DUP_ENTRY'
  );
}
