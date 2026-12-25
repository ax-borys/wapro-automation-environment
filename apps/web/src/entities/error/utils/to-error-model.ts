import * as v from 'valibot';
import { errorModelSchema } from '../error-context';
import type { ErrorModel } from '../error-context';
import { errorMessage } from './error-message';

/** An API error as it is; anything else (a thrown Error, a network failure) as an app error. */
export function toErrorModel(error: unknown): ErrorModel {
   const parsed = v.safeParse(errorModelSchema, error);
   const message = errorMessage(error, 'Something went wrong.');

   return parsed.success
      ? { ...parsed.output, message }
      : { code: 'INTERNAL', source: 'app', provider: null, message };
}
