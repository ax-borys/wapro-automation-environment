import { useCallback, useContext } from 'react';
import { errorContext, setErrorContext } from '../error-context';
import { toErrorModel } from '../utils/to-error-model';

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
