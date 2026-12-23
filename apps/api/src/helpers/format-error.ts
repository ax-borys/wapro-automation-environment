import type { AllegroError } from '@wae/allegro';
import {
   AppError,
   statusToCode,
   UpstreamError,
   ValidationError,
} from '@wae/error';
import type { InferErrorFormat } from '@wae/error';
import { HTTPException } from 'hono/http-exception';
import type { GenericSchema } from 'valibot';

export type FormattedError =
   | InferErrorFormat<AppError>
   | InferErrorFormat<UpstreamError>
   | InferErrorFormat<AllegroError>
   | InferErrorFormat<ValidationError<GenericSchema>>;

export function formatError<
   T extends {
      details?: FormattedError['details'];
      cause?: unknown;
      message?: string;
   },
>(error: T): FormattedError {
   if (error instanceof AppError) {
      return error.format();
   } else if (error instanceof UpstreamError) {
      return error.format();
   } else if (error instanceof ValidationError) {
      return error.format();
   } else if (error instanceof HTTPException) {
      // Hono's own answers, e.g. for a body that isn't JSON.
      return new AppError(
         statusToCode(error.status),
         error.message,
      ).format();
   } else {
      return new AppError(
         'INTERNAL',
         error.message ?? 'Something went wrong',
         error instanceof Error ? error : undefined,
      ).format();
   }
}
