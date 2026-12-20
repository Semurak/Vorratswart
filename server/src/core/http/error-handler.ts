import type { FastifyError, FastifyInstance } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from 'fastify-type-provider-zod';
import { ERROR_CODES, type ApiError } from '@vorratswart/shared/contracts';
import { AppError } from '../errors.js';

/** Maps every error to the uniform `{ error: { code, message, details } }` body. */
export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    if (error instanceof AppError) {
      const body: ApiError = {
        error: { code: error.code, message: error.message, details: error.details },
      };
      return reply.status(error.statusCode).send(body);
    }

    if (hasZodFastifySchemaValidationErrors(error)) {
      const body: ApiError = {
        error: {
          code: ERROR_CODES.validation,
          message: 'Request validation failed',
          details: error.validation.map((v) => ({
            path: v.instancePath,
            message: v.message,
          })),
        },
      };
      return reply.status(400).send(body);
    }

    if (isResponseSerializationError(error)) {
      request.log.error({ err: error, issues: error.cause.issues }, 'Response does not match schema');
    } else if ((error.statusCode ?? 500) < 500) {
      const body: ApiError = { error: { code: error.code ?? 'BAD_REQUEST', message: error.message } };
      return reply.status(error.statusCode ?? 400).send(body);
    } else {
      request.log.error({ err: error }, 'Unhandled error');
    }

    const body: ApiError = {
      error: { code: ERROR_CODES.internal, message: 'Internal server error' },
    };
    return reply.status(500).send(body);
  });
}
