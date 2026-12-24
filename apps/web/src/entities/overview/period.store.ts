import type { Period } from '@wae/kernel';
import { create } from 'zustand';

/** What the switch calls each period. */
export const PERIODS: Record<Period, string> = {
   today: 'Today',
   week: '7 days',
   month: 'Month',
};

type PeriodStore = {
   period: Period;
   setPeriod: (period: Period) => void;
};

/** Shared by the widgets, and kept while the user visits other pages. */
export const usePeriodStore = create<PeriodStore>()((set) => ({
   period: 'month',
   setPeriod: (period) => set({ period }),
}));
