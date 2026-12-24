'use client';

import { BoardCell, BoardCellHeader } from '@/components/ui/board';
import { useChannelsStore } from '@/entities/channel';
import { useTasks } from '@/entities/order';
import { useOverview } from '@/entities/overview';
import { useNow } from '@/hooks/use-now';
import { usePointing } from '@/hooks/use-pointing';
import { useRows } from '@/hooks/use-rows';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CheckId, Problem } from '../model/checks';
import { checksOf } from '../model/checks';
import type { OrderTasks } from '../model/tasks';
import { tasksByOrder } from '../model/tasks';
import { BehindCheck } from './behind-check';
import { CheckBlock } from './check-block';
import { LoadingTasks, NothingToDo, OrderList } from './task-list';

const LIMIT = 8;

/**
 * What needs staff. Pointing at a check lists what's behind it. Focus doesn't:
 * Tab passes every check before the list, so it would always end at the last.
 */
export function WorkOverview({ className }: { className?: string }) {
   const { overview, isLoading } = useOverview();
   const channels = useChannelsStore((s) => s.channels);
   const nowMs = useNow(true, 60_000);
   const now = new Date(nowMs);
   const tasks = useTasks(nowMs);
   const orders = tasks && tasksByOrder(tasks);
   const pointing = usePointing<CheckId | 'all'>('all');
   const checks = checksOf({
      channels,
      tasks,
      stock: isLoading ? null : overview,
      now,
   });
   const pointed = checks.find(
      (check): check is Problem =>
         check.state === 'problem' && check.id === pointing.id,
   );

   return (
      <div className={cn('grid gap-px xl:grid-rows-[5fr_6fr]', className)}>
         <BoardCell className="bg-transparent p-0">
            <h2 className="sr-only">What needs attention</h2>
            <ul className="grid min-h-72 flex-1 auto-rows-fr grid-cols-3 gap-px">
               {checks.map((check) => (
                  <li key={check.id} className="flex min-w-0 bg-background">
                     <CheckBlock
                        check={check}
                        isPointed={check === pointed}
                        {...pointing.on(check.id)}
                     />
                  </li>
               ))}
            </ul>
         </BoardCell>
         <BoardCell aria-busy={tasks === null}>
            {pointed ? (
               <BehindCheck
                  problem={pointed}
                  now={now}
                  limit={LIMIT}
                  onShowAll={pointing.reset}
               />
            ) : (
               <>
                  <BoardCellHeader title="Waiting longest" href="/orders/pending">
                     {orders ? plural(orders.length, 'order') : null}
                  </BoardCellHeader>
                  <AllOrders orders={orders} now={now} />
               </>
            )}
         </BoardCell>
      </div>
   );
}

function AllOrders({
   orders,
   now,
}: {
   orders: Array<OrderTasks> | null;
   now: Date;
}) {
   const {
      overview: { recording, days },
      isLoading,
   } = useOverview();
   const listed = orders?.slice(0, LIMIT);
   const rowOf = useRows(
      listed ? { group: 'all', ids: listed.map(({ id }) => id) } : null,
   );

   if (!listed) {
      return <LoadingTasks count={LIMIT} />;
   }

   return listed.length ? (
      <OrderList orders={listed} rowOf={rowOf} now={now} />
   ) : (
      <NothingToDo
         recorded={recording.at(-1)?.orders ?? 0}
         sent={days.at(-1)?.sent ?? 0}
         isLoading={isLoading}
      />
   );
}
