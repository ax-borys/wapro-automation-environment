import type { StatusCode } from 'hono/utils/http-status';
import type { ErrorCode } from './error-code';
import { codeToStatus } from './utils';

/**
 * A cause as it is sent to clients. Errors of this package format themselves, so a
 * chain of causes keeps each level's code, message and details. Any other error keeps
 * its name and message, which JSON.stringify would otherwise drop.
 */
/** What every error of this package's format() returns, at the least. */
export type FormattedBaseError = {
   code: ErrorCode;
   message: string;
   source: string;
   cause?: FormattedCause;
   details?: unknown;
};

export type FormattedCause =
   | FormattedBaseError
   | { name: string; message: string; cause?: FormattedCause }
   | undefined;

export function formatCause(cause: unknown): FormattedCause {
   if (cause instanceof BaseError) {
      return cause.format();
   }

   if (cause instanceof Error) {
      return {
         name: cause.name,
         message: cause.message,
         ...(cause.cause !== undefined && { cause: formatCause(cause.cause) }),
      };
   }

   return undefined;
}

export abstract class BaseError extends Error {
   abstract readonly source: 'app' | 'upstream';
   abstract readonly name: string;

   readonly code: ErrorCode;
   readonly cause?: Error;
   readonly details?: unknown;

   retryable?: boolean;
   retryAfter?: number;

   constructor(
      code: ErrorCode,
      message: string,
      cause?: BaseError['cause'],
      details?: unknown,
      options?: { retryable?: boolean; retryAfter?: number },
   ) {
      super(message);
      this.code = code;
      this.cause = cause;
      this.details = details;
      this.retryable = options?.retryable;
      this.retryAfter = options?.retryAfter;
   }

   get status(): StatusCode {
      return codeToStatus(this.code);
   }

   public toString(): string {
      return `${this.name}(${this.code}): ${
         this.message
      } - caused by ${this.cause?.toString()}`;
   }

   abstract format(): FormattedBaseError;
}
