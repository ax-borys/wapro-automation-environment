'use client';

import { useState } from 'react';
import type { HomeData, Period } from '../demo-home';
import { Half, ShopHalf, WorkList, usePointing } from '../linked';
import { Cell, Checks, Sheet } from '../sheet';

/** Halves in two tones: work is dark, the shop is light. */
export function D29Ink({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const pointing = usePointing();

   return (
      <Sheet data={data} period={period} onPeriod={setPeriod}>
         <Half className="dark bg-neutral-800 text-foreground xl:col-span-5 xl:grid-rows-[minmax(17rem,1fr)_minmax(16rem,1fr)]">
            <Cell className="p-0 xl:col-span-6">
               <Checks
                  data={data}
                  look="solid"
                  pointing={pointing}
                  className="bg-neutral-800"
               />
            </Cell>
            <WorkList
               data={data}
               pointing={pointing}
               limit={8}
               className="xl:col-span-6"
            />
         </Half>
         <ShopHalf data={data} period={period} className="xl:col-span-7" />
      </Sheet>
   );
}
