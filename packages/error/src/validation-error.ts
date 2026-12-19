import type {
   GenericSchema,
   GenericSchemaAsync,
   InferIssue,
   ValiError,
} from 'valibot';
import { BaseError, formatCause } from './base-error';

export class ValidationError<
   TSchema extends GenericSchema | GenericSchemaAsync,
> extends BaseError {
   readonly source = 'app';
   readonly name = 'ValidationError';
   readonly details?: { issues: Array<InferIssue<TSchema>> };

   constructor(
      message: string,
      cause?: ValiError<TSchema>,
      details?: ValidationError<TSchema>['details'],
   ) {
      super('VALIDATION', message, cause, details);
      this.details = details;
   }

   format() {
      return {
         code: this.code,
         message: this.message,
         source: this.source,
         cause: formatCause(this.cause),
         details: this.details,
      };
   }
}

export type ValidationErrorFormatted<
   TSchema extends GenericSchema | GenericSchemaAsync,
> = ReturnType<ValidationError<TSchema>['format']>;
