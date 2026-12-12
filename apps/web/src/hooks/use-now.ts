import { useEffect, useState } from 'react';

/** Current time, updated every `everyMs` while `active`. */
export function useNow(active = true, everyMs = 1000): number {
   const [now, setNow] = useState(() => Date.now());

   useEffect(() => {
      if (!active) {
         return;
      }

      const id = setInterval(() => setNow(Date.now()), everyMs);

      return () => clearInterval(id);
   }, [active, everyMs]);

   return now;
}
