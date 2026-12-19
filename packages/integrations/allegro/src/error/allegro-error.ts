import type { ErrorCode } from '@wae/error';
import { UpstreamError } from '@wae/error';
import type { GenericSchema, InferIssue } from 'valibot';

export type AllegroErrorDetails = {
   /** HTTP status Allegro answered with. */
   originalStatus?: number;
   /** Body Allegro answered with: parsed JSON, or text when it is not JSON. */
   body?: unknown;
   /** Why Allegro's response did not match the expected schema. */
   issues?: Array<InferIssue<GenericSchema>>;
   reason?: 'BAD_DEVICE_CODE';
};

export class AllegroError extends UpstreamError<AllegroErrorDetails> {
   constructor(
      code: ErrorCode,
      message: string,
      cause?: UpstreamError['cause'],
      details?: AllegroErrorDetails,
   ) {
      super(code, 'allegro', message, cause, details);
   }
}

/** Allegro answered, but not with what this package expects (its API may have changed). */
export const contractMismatch = (msg: string, details?: AllegroErrorDetails) =>
   new AllegroError('UNAVAILABLE', msg, undefined, details);

export const invalidReference = (msg?: string) =>
   new AllegroError('INVALID_REFERENCE', msg ?? 'Invalid reference');

export const badDeviceCode = (msg?: string, cause?: AllegroError['cause']) =>
   new AllegroError(
      'UNPROCESSABLE',
      msg ?? 'Device code has been used or is not provided',
      cause,
      { reason: 'BAD_DEVICE_CODE' },
   );

export const errorOccured = (
   code: ErrorCode,
   msg: string,
   cause?: AllegroError['cause'],
   details?: AllegroErrorDetails,
) => new AllegroError(code, msg, cause, details);
