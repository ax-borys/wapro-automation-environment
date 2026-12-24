'use client';

import { BoardCell, BoardCellHeader } from '@/components/ui/board';
import { Meter, moveMeter } from '@/components/ui/charts';
import { Count } from '@/components/ui/count';
import { Skeleton } from '@/components/ui/skeleton';
import { useOverview } from '@/entities/overview';
import { useMovingParts } from '@/hooks/use-motion';
import { useRows, useShown } from '@/hooks/use-rows';
import { cn } from '@/lib/utils';
import type { Share } from '../model/shares';
import { LISTED_METHODS, sharesOf } from '../model/shares';

/** With more space between them, five rows make the page scroll at 1440×900. */
const listClassName =
   'mt-2 flex flex-1 flex-col justify-around gap-1.5 text-sm';

export function DeliveryShare({ className }: { className?: string }) {
   const {
      overview: { deliveries },
      isLoading,
   } = useOverview();
   const shares = sharesOf(deliveries);
   const rowOf = useRows(
      isLoading ? null : { group: 'month', ids: shares.map(({ name }) => name) },
   );

   return (
      <BoardCell className={className} aria-busy={isLoading}>
         <BoardCellHeader
            title="How orders leave"
            href="/integrations/allegro/delivery-methods"
         >
            this month
         </BoardCellHeader>
         {isLoading ? <LoadingShares /> : <Shares shares={shares} rowOf={rowOf} />}
      </BoardCell>
   );
}

const percentText = (percent: number) => `${percent}%`;

function Shares({
   shares,
   rowOf,
}: {
   shares: Array<Share>;
   rowOf: ReturnType<typeof useRows>;
}) {
   // "Other" can have more than the first one.
   const max = Math.max(1, ...shares.map(({ orders }) => orders));
   const barRef = useMovingParts(
      {
         to: Object.fromEntries(
            shares.map(({ name, orders }) => [name, orders / max]),
         ),
         shown: useShown('month'),
      },
      (bar, share) => {
         bar.style.transform = moveMeter(share);
      },
   );

   if (!shares.length) {
      return (
         <p className="mt-2 text-sm text-muted-foreground">Nothing sold yet.</p>
      );
   }

   return (
      <ul className={listClassName}>
         {shares.map(({ name, orders, percent }) => (
            <li
               key={name}
               className={cn('flex flex-col gap-1', rowOf(name).className)}
            >
               <span className="flex justify-between gap-3">
                  <span className="truncate">{name}</span>
                  <Count
                     value={percent}
                     textOf={percentText}
                     shown={rowOf(name).shown}
                  />
               </span>
               <Meter
                  value={orders}
                  max={max}
                  label={name}
                  barRef={barRef(name)}
               />
            </li>
         ))}
      </ul>
   );
}

const LoadingShares = () => (
   <div className={listClassName}>
      {/* The listed methods and "Other", each as high as its text and line. */}
      {Array.from({ length: LISTED_METHODS + 1 }, (_, i) => (
         <Skeleton key={i} className="h-7.5" />
      ))}
   </div>
);
