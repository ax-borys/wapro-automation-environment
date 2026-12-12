import { useCallback, useContext } from 'react';
import * as v from 'valibot';
import {
   errorContext,
   errorModelSchema,
   setErrorContext,
} from '../error-context';
import type { ErrorModel } from '../error-context';

/** An API error as it is; anything else (a thrown Error, a network failure) as an app error. */
function toErrorModel(error: unknown): ErrorModel {
   const parsed = v.safeParse(errorModelSchema, error);

   if (parsed.success) {
      return parsed.output;
   }

   return {
      code: 'INTERNAL',
      source: 'app',
      provider: null,
      message:
         error instanceof Error && error.message
            ? error.message
            : 'Something went wrong.',
   };
}

export function useError() {
   const error = useContext(errorContext);
   const setError = useContext(setErrorContext);

   // Stable, so effects can list them as dependencies without re-running.
   const raiseError = useCallback(
      (error: unknown) => {
         setError?.(toErrorModel(error));
      },
      [setError],
   );

   const clearError = useCallback(() => {
      setError?.(null);
   }, [setError]);

   return { error, raiseError, clearError };
}
