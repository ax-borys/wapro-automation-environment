import Link from 'next/link';
import { BoardCellHeader } from '@/components/ui/board';
import { Button } from '@/components/ui/button';
import { Count } from '@/components/ui/count';
import { OfferRow } from '@/components/ui/offer-row';
import { useRows } from '@/hooks/use-rows';
import { cn } from '@/lib/utils';
import { checkMeta } from '../model/check-meta';
import type { Problem, Subject } from '../model/checks';
import { taskKeyOf } from '../model/tasks';
import { TaskList } from './task-list';

const leftText = (count: number) => `${count} left`;

function idsOf(subject: Subject, limit: number): Array<string> {
   switch (subject.type) {
      case 'tasks':
         return subject.tasks.slice(0, limit).map((task) => taskKeyOf(task));
      case 'offers':
         return subject.offers.slice(0, limit).map(({ id }) => id);
      case 'channels':
         return [];
   }
}

/** The orders, offers or channels one check counted. */
export function BehindCheck({
   problem: { id, count, detail, subject },
   now,
   limit,
   onShowAll,
}: {
   problem: Problem;
   now: Date;
   limit: number;
   onShowAll: () => void;
}) {
   const { one, many, href, action } = checkMeta[id];
   const rowOf = useRows({ group: id, ids: idsOf(subject, limit) });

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
            <TaskList
               tasks={subject.tasks.slice(0, limit)}
               rowOf={rowOf}
               now={now}
            />
         ) : null}
         {subject.type === 'offers' ? (
            <ol className="mt-1 flex flex-1 flex-col divide-y">
               {subject.offers.slice(0, limit).map((offer, i) => (
                  <li
                     key={offer.id}
                     className={cn(
                        'flex max-h-16 min-h-10 flex-1',
                        rowOf(offer.id).className,
                     )}
                  >
                     <OfferRow offer={offer} place={i + 1} href={href}>
                        <Count
                           value={offer.stock ?? 0}
                           textOf={leftText}
                           shown={rowOf(offer.id).shown}
                        />
                     </OfferRow>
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
