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

/** The HTTP status Allegro refused a request with, if it answered at all. */
export const allegroStatusOf = ({ cause }: AllegroError): number | undefined =>
   cause instanceof AllegroError ? cause.details?.originalStatus : undefined;

/** Not the order's fault: any other request would be refused as well. */
export const isRateLimited = (error: AllegroError): boolean =>
   allegroStatusOf(error) === 429;

/** Allegro couldn't be reached: the next request would only wait as well. */
export const isUnanswered = ({ code }: AllegroError): boolean =>
   code === 'UPSTREAM_TIMEOUT';

/** Allegro's own trouble: nothing is wrong with what was asked for. */
export const isOutage = (error: AllegroError): boolean =>
   isUnanswered(error) || (allegroStatusOf(error) ?? 0) >= 500;

/** What failed, and why. */
export const describeWithCause = ({ message, cause }: AllegroError): string =>
   `${message} ${cause?.message ?? ''}`.trim();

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
