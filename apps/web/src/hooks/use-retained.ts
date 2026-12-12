import { useState } from 'react';

/**
 * The value, or the last non-null one once it becomes null. Keeps a closing
 * dialog's content (title, message) on screen while its close animation runs.
 */
export function useRetained<T>(value: T | null): T | null {
   const [retained, setRetained] = useState(value);

   if (value !== null && value !== retained) {
      setRetained(value);
   }

   return value ?? retained;
}
