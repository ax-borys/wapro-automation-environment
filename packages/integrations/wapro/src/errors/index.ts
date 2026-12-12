import type { ErrorCode } from '@wae/error';
import { UpstreamError } from '@wae/error';

export class WaproError<
   TDetails extends Record<string, unknown> | undefined = undefined,
> extends UpstreamError<TDetails> {
   constructor(
      code: ErrorCode,
      message: string,
      cause?: UpstreamError['cause'],
      details?: TDetails,
   ) {
      super(code, 'wapro', message, cause, details);
   }
}

export const errorOccured = (
   code: ErrorCode,
   message: string,
   cause?: WaproError['cause'],
   details?: WaproError['details'],
) => new WaproError(code, message, cause, details);
