'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { HomeData, Period } from '../demo-home';
import {
   Cell,
   Checks,
   FactCells,
   HeatCell,
   LeaveCell,
   MonthsCell,
   NamesCell,
   OffersCell,
   Sheet,
   factsOf,
} from '../sheet';

/** Work on the left, the shop on the right, and one line between them. */
export function C17Halves({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const facts = factsOf(data, period);

   return (
      <Sheet data={data} period={period} onPeriod={setPeriod}>
         <Half className="xl:col-span-5 xl:grid-rows-[minmax(17rem,1fr)_minmax(16rem,1fr)]">
            <Cell className="p-0 xl:col-span-6">
               <Checks data={data} look="tint" />
            </Cell>
            <NamesCell data={data} limit={8} className="xl:col-span-6" />
         </Half>
         <Half className="xl:col-span-7 xl:grid-rows-[auto_minmax(14rem,1fr)_minmax(14rem,1fr)]">
            <FactCells
               facts={[facts[0], facts[1], facts[3]]}
               className="last:col-span-2 xl:col-span-2 xl:last:col-span-2"
            />
            <MonthsCell data={data} className="xl:col-span-4" />
            <OffersCell
               data={data}
               period={period}
               className="xl:col-span-2 xl:row-span-1"
               runners={1}
            />
            <HeatCell data={data} className="xl:col-span-4" />
            <LeaveCell data={data} className="xl:col-span-2" />
         </Half>
      </Sheet>
   );
}

const Half = ({
   className,
   children,
}: {
   className?: string;
   children: React.ReactNode;
}) => (
   <div
      className={cn(
         'col-span-2 grid min-w-0 grid-cols-2 gap-px xl:grid-cols-6',
         className,
      )}
   >
      {children}
   </div>
);
