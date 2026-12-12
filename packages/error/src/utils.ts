import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ErrorCode } from './error-code';
import type { BaseError } from './base-error';

/** HTTP status the API answers with for each error code. */
export const ERROR_CODE_STATUS = {
   VALIDATION: 400,
   UNAUTHORIZED: 401,
   FORBIDDEN: 403,
   NOT_FOUND: 404,
   CONFLICT: 409,
   INVALID_REFERENCE: 422,
   UNPROCESSABLE: 422,
   RATE_LIMITED: 429,
   INTERNAL: 500,
   // an upstream service (Allegro, WAPRO) answered with an error or unusable data
   UNAVAILABLE: 502,
   // an upstream service could not be reached or did not answer in time
   UPSTREAM_TIMEOUT: 504,
} as const satisfies Record<ErrorCode, ContentfulStatusCode>;

export type HandledStatusCodes =
   (typeof ERROR_CODE_STATUS)[keyof typeof ERROR_CODE_STATUS];

export function codeToStatus(code: ErrorCode): HandledStatusCodes {
   return ERROR_CODE_STATUS[code] ?? 500;
}

/** Maps a status received from an upstream service to the closest error code. */
export function statusToCode(status: number): ErrorCode {
   switch (status) {
      case 400:
         return 'VALIDATION';
      case 401:
         return 'UNAUTHORIZED';
      case 403:
         return 'FORBIDDEN';
      case 404:
         return 'NOT_FOUND';
      case 409:
         return 'CONFLICT';
      case 422:
         return 'UNPROCESSABLE';
      case 429:
         return 'RATE_LIMITED';
      case 502:
      case 503:
         return 'UNAVAILABLE';
      case 504:
         return 'UPSTREAM_TIMEOUT';
      default:
         return 'INTERNAL';
   }
}

export type InferErrorFormat<T extends BaseError> = ReturnType<T['format']>;
