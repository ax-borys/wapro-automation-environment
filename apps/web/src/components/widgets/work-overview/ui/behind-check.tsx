import Link from 'next/link';
import { BoardCellHeader } from '@/components/ui/board';
import { Button } from '@/components/ui/button';
import { OfferRow } from '@/components/ui/offer-row';
import { checkMeta } from '../model/check-meta';
import type { Check } from '../model/checks';
import { TaskList } from './task-list';

/** The orders, offers or channels one check counted. */
export function BehindCheck({
   check: { id, count, detail, subject },
   at,
   limit,
   onShowAll,
}: {
   check: Check;
   at: Date;
   limit: number;
   onShowAll: () => void;
}) {
   const { one, many, href, action } = checkMeta[id];

   return (
      <>
         <BoardCellHeader
            title={`${count} ${count === 1 ? one : many}`}
            href={href}
         >
            <button
               type="button"
               onClick={onShowAll}
               className="rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
               Show all
            </button>
         </BoardCellHeader>
         {subject.type === 'tasks' ? (
            <TaskList tasks={subject.tasks.slice(0, limit)} at={at} />
         ) : null}
         {subject.type === 'offers' ? (
            <ol className="mt-1 flex flex-1 flex-col divide-y">
               {subject.offers.slice(0, limit).map((offer, i) => (
                  <li key={offer.id} className="flex max-h-16 min-h-10 flex-1">
                     <OfferRow offer={offer} place={i + 1} href={href} />
                  </li>
               ))}
            </ol>
         ) : null}
         {subject.type === 'channels' ? (
            <div className="mt-2 flex flex-col items-start gap-3 text-sm text-muted-foreground">
               <p>{detail}. New orders and cancellations may be missing.</p>
               <Button asChild size="sm" variant="outline">
                  <Link href={href}>{action}</Link>
               </Button>
            </div>
         ) : null}
      </>
   );
}
