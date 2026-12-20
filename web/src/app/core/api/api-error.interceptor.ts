import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { isApiErrorBody } from '@vorratswart/shared';
import { catchError, throwError } from 'rxjs';
import { ApiFailure, userMessageFor } from './api-error';

/** Converts every HTTP error into an ApiFailure with a German message. */
export const apiErrorInterceptor: HttpInterceptorFn = (request, next) =>
  next(request).pipe(
    catchError((error: unknown) => {
      if (!(error instanceof HttpErrorResponse)) return throwError(() => error);
      if (error.status === 0) {
        return throwError(
          () => new ApiFailure(0, 'OFFLINE', 'Keine Verbindung zum Server. Bist du im Heimnetz?'),
        );
      }
      const body = isApiErrorBody(error.error) ? error.error : undefined;
      const code = body?.error.code ?? 'HTTP_' + error.status;
      return throwError(
        () =>
          new ApiFailure(
            error.status,
            code,
            userMessageFor(code, `Anfrage fehlgeschlagen (${error.status}).`),
            body?.error.details,
          ),
      );
    }),
  );
