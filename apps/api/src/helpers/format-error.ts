import type { AllegroError } from '@wae/allegro';
import { UpstreamError, AppError, ValidationError } from '@wae/error';
import type { InferErrorFormat } from '@wae/error';
import type { WaproError } from '@wae/wapro';
import type { GenericSchema } from 'valibot';

export type FormattedError =
   | InferErrorFormat<AppError>
   | InferErrorFormat<UpstreamError>
   | InferErrorFormat<AllegroError>
   | InferErrorFormat<WaproError>
   | InferErrorFormat<ValidationError<GenericSchema>>;

export function formatError<
   T extends {
      details?: FormattedError['details'];
      cause?: any;
      message?: string;
   },
>(error: T): FormattedError {
   if (error instanceof AppError) {
      return error.format();
   } else if (error instanceof UpstreamError) {
      return error.format();
   } else if (error instanceof ValidationError) {
      return error.format();
   } else {
      return new AppError(
         'INTERNAL',
         error.message ?? 'Something went wrong',
         error instanceof Error ? error : undefined,
      ).format();
   }
}
