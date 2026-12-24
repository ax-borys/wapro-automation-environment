import { useState } from 'react';
import type { Shown } from '@/lib/motion';
import type { NewRows, Rows } from '@/lib/rows';
import { nextRows } from '@/lib/rows';

const FADE_IN =
   'motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200';

function isSame({ group, shown }: Rows, next: NewRows | null): boolean {
   const ids = [...shown.keys()];
   const nextIds = [...new Set(next?.ids)];

   // The order too: moving a row that still has the class fades it in again.
   return (
      group === (next?.group ?? null) &&
      ids.length === nextIds.length &&
      ids.every((id, i) => id === nextIds[i])
   );
}

type RowMotion = {
   /** Where the row's numbers start from: pass it to `<Count>`. */
   shown: Shown;
   /** Fades the row in when it's new. */
   className: string | undefined;
};

/** How each row of a list moves. null = it's loading. See `nextRows()`. */
export function useRows(next: NewRows | null): (id: string) => RowMotion {
   const [rows, setRows] = useState(() => nextRows(null, next));

   if (!isSame(rows, next)) {
      setRows(nextRows(rows, next));
   }

   return (id) => ({
      shown: rows.shown.get(id) ?? new Map(),
      className: rows.fading.has(id) ? FADE_IN : undefined,
   });
}

const ONLY = 'only';

/** The numbers of something that isn't a list. Another group doesn't move. */
export const useShown = (group: string): Shown =>
   useRows({ group, ids: [ONLY] })(ONLY).shown;
