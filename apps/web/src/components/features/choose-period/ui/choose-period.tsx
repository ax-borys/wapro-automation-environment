'use client';

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { Period } from '@/entities/overview';
import { PERIODS, usePeriodStore } from '@/entities/overview';

const isPeriod = (value: string): value is Period => value in PERIODS;

/** What the numbers of the home page are for. */
export function ChoosePeriod() {
   const { period, setPeriod } = usePeriodStore();

   return (
      <Tabs
         value={period}
         onValueChange={(value) => {
            if (isPeriod(value)) {
               setPeriod(value);
            }
         }}
      >
         <TabsList aria-label="Period">
            {Object.entries(PERIODS).map(([id, name]) => (
               <TabsTrigger key={id} value={id}>
                  {name}
               </TabsTrigger>
            ))}
         </TabsList>
      </Tabs>
   );
}
