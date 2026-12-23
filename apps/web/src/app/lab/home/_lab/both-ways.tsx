'use client';

// "Both ways" won the fourth round. Its layout is here once; the fifth round
// only changes how it looks.
import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { HomeData, Period } from './demo-home';
import { Half, WorkList, usePointing } from './linked';
import {
   Cell,
   Checks,
   FactCells,
   HeatCell,
   LeaveCell,
   Sheet,
   factsOf,
} from './sheet';
import { NumberChart } from './variants/d24-both';
import type { WinnerLook } from './winners';
import { BestOffers } from './winners';

export type Style = {
   blocks: React.ComponentProps<typeof Checks>['look'];
   winner: WinnerLook;
   /** On the whole sheet: the charts' colour, corners, fonts. */
   className?: string;
   /** On the work side only. */
   workClassName?: string;
   /** On both sides. */
   halfClassName?: string;
   /** Around everything, the top bar included. */
   pageClassName?: string;
};

export function BothWays({
   data,
   style: { blocks, winner, className, workClassName, halfClassName, pageClassName },
}: {
   data: HomeData;
   style: Style;
}) {
   const [period, setPeriod] = useState<Period>('month');
   const work = usePointing();
   const number = usePointing('Sales');

   return (
      <div className={cn('flex min-h-full flex-col *:flex-1', pageClassName)}>
         <Sheet
            data={data}
            period={period}
            onPeriod={setPeriod}
            className={className}
         >
            <Half
               className={cn(
                  'xl:col-span-5 xl:grid-rows-[minmax(17rem,1fr)_minmax(16rem,1fr)]',
                  halfClassName,
                  workClassName,
               )}
            >
               <Cell className="overflow-hidden p-0 xl:col-span-6">
                  <Checks data={data} look={blocks} pointing={work} />
               </Cell>
               <WorkList
                  data={data}
                  pointing={work}
                  limit={8}
                  className="xl:col-span-6"
               />
            </Half>
            <Half
               className={cn(
                  'xl:col-span-7 xl:grid-cols-12 xl:grid-rows-[auto_auto_minmax(17rem,1.4fr)_minmax(13rem,1fr)]',
                  halfClassName,
               )}
            >
               <FactCells
                  facts={factsOf(data, period)}
                  pointing={number}
                  className="xl:col-span-4 *:py-2"
               />
               <NumberChart
                  data={data}
                  period={period}
                  name={number.id ?? 'Sales'}
                  className="xl:col-span-6"
               />
               <BestOffers
                  data={data}
                  period={period}
                  look={winner}
                  className="xl:col-span-6"
               />
               <HeatCell data={data} className="xl:col-span-6" />
               <LeaveCell data={data} className="xl:col-span-6" />
            </Half>
         </Sheet>
      </div>
   );
}
