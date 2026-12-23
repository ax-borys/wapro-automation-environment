'use client';

import { useState } from 'react';
import type { HomeData, Period } from '../demo-home';
import { Half, ShopHalf, WorkList, usePointing } from '../linked';
import { Cell, Checks, Sheet } from '../sheet';

/** Halves, where the list follows the block you point at. */
export function D21LinkedHalves({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');
   const pointing = usePointing();

   return (
      <Sheet data={data} period={period} onPeriod={setPeriod}>
         <Half className="xl:col-span-5 xl:grid-rows-[minmax(17rem,1fr)_minmax(16rem,1fr)]">
            <Cell className="p-0 xl:col-span-6">
               <Checks data={data} look="tint" pointing={pointing} />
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
