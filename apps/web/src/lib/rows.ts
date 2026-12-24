import type { Shown } from './motion';

/** What a list has on screen. */
export type Rows = {
   /** What the rows are of, e.g. the period. null = still loading. */
   group: string | null;
   /** The numbers of each row. */
   shown: ReadonlyMap<string, Shown>;
   /** The rows that fade in. */
   fading: ReadonlySet<string>;
};

export type NewRows = { group: string; ids: Array<string> };

/**
 * The list after an answer. Rows are matched by id: one that stays keeps its
 * numbers, so they count on from there, and a new one fades in with its own.
 * Another group is other data, so nothing moves. `before` null = the list has
 * just appeared; `next` null = it's loading.
 */
export function nextRows(before: Rows | null, next: NewRows | null): Rows {
   if (!next) {
      return { group: null, shown: new Map(), fading: new Set() };
   }

   const { group, ids } = next;
   const kept = before?.group === group ? before.shown : new Map<string, Shown>();
   const fades = before !== null && [null, group].includes(before.group);

   return {
      group,
      shown: new Map(
         ids.map((id): [string, Shown] => [id, kept.get(id) ?? new Map()]),
      ),
      fading: new Set(fades ? ids.filter((id) => !kept.has(id)) : []),
   };
}
