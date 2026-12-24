let moment = 0;

/** Take it when asking the API: it says which of two answers is newer. */
export const nextMoment = () => {
   moment += 1;

   return moment;
};

/**
 * Knows the latest value of each id, whatever order the answers arrive in. Of
 * two loads, the one asked for later wins. A change made here wins over every
 * load asked for before it was saved.
 */
export function createLatest<T>() {
   const latest = new Map<string, { at: number; value: T }>();
   const changedAt = new Map<string, number>();

   return {
      /** Takes a loaded value, unless a newer one is known. Gives the latest. */
      load: (id: string, value: T, askedAt: number): T => {
         const known = latest.get(id);

         if (known && known.at > askedAt) {
            return known.value;
         }

         latest.set(id, { at: askedAt, value });

         return value;
      },
      change: (id: string, value: T) => {
         const at = nextMoment();

         latest.set(id, { at, value });
         changedAt.set(id, at);
      },
      /** undefined = nothing known. */
      get: (id: string): T | undefined => latest.get(id)?.value,
      /** What was changed here since the moment. Loads don't count. */
      changedSince: (start: number): Array<string> =>
         [...changedAt].flatMap(([id, at]) => (at > start ? [id] : [])),
   };
}

/**
 * Tells whether a whole list that arrived may be shown: not once one that was
 * asked for later is on screen. Ask only for answers: a failed load doesn't
 * count.
 */
export function createLatestList() {
   let shownAt = 0;

   return {
      show: (askedAt: number): boolean => {
         if (askedAt < shownAt) {
            return false;
         }

         shownAt = askedAt;

         return true;
      },
   };
}
