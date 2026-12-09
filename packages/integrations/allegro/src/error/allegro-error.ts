import { BaseError, ErrorCode, UpstreamError } from '@wae/error';
import { GenericSchema, InferIssue } from 'valibot';

export class AllegroError<
   TSchema extends GenericSchema = GenericSchema,
   TDetails extends {
      originalStatus?: number;
      originalMessage?: string;
      issues?: InferIssue<TSchema>[];
      raw?: string;
      reason?: 'BAD_DEVICE_CODE' | string;
   } = {
      originalStatus?: number;
      originalMessage?: string;
      issues?: InferIssue<TSchema>[];
      raw?: string;
      reason?: 'BAD_DEVICE_CODE';
   },
> extends UpstreamError<TDetails> {
   constructor(
      code: ErrorCode,
      message: string,
      cause?: UpstreamError<TDetails>['cause'],
      details?: TDetails,
   ) {
      super(code, 'allegro', message, cause, details);
   }
}

export const contractMismatch = <TSchema extends GenericSchema>(
   msg: string,
   details?: AllegroError['details'],
) => new AllegroError<TSchema>('UNAVAILABLE', msg, undefined, details);

export const invalidReference = <TSchema extends GenericSchema>(msg?: string) =>
   new AllegroError<TSchema>('INVALID_REFERENCE', msg ?? 'Invalid reference');

export const badDeviceCode = <TSchema extends GenericSchema>(msg?: string) =>
   new AllegroError<TSchema>(
      'UNPROCESSABLE',
      msg ?? 'Device code has been used or is not provided',
      undefined,
      { reason: 'BAD_DEVICE_CODE' },
   );

export const errorOccured = <TDetails>(
   code: ErrorCode,
   msg: string,
   cause?: AllegroError['cause'],
   details?: AllegroError['details'],
) => new AllegroError(code, msg, cause, details);
