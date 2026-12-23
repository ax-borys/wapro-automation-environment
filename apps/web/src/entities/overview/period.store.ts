import { create } from 'zustand';
import type { Period } from './types';

type PeriodStore = {
   period: Period;
   setPeriod: (period: Period) => void;
};

/** Shared by the widgets, and kept while the user visits other pages. */
export const usePeriodStore = create<PeriodStore>()((set) => ({
   period: 'month',
   setPeriod: (period) => set({ period }),
}));
