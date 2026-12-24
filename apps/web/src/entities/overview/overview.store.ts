import type { Overview } from '@wae/contract';
import { create } from 'zustand';

type OverviewStore = {
   /** The answer on screen. null = none yet. */
   overview: Overview | null;
   /** Shows an answer, unless the one on screen is for a later moment. */
   showOverview: (answer: Overview) => void;
   isUpdating: boolean;
   /** Why the last update failed, or a part of it. null = it didn't. */
   failure: { error: unknown } | null;
};

/** Kept while the user visits other pages. */
export const useOverviewStore = create<OverviewStore>()((set) => ({
   overview: null,
   showOverview: (answer) =>
      set(({ overview }) =>
         overview && overview.calculatedAt > answer.calculatedAt
            ? {}
            : { overview: answer },
      ),
   isUpdating: false,
   failure: null,
}));
