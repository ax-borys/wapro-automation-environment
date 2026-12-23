'use client';

import { BoardCell, BoardCellHeader } from '@/components/ui/board';
import { useOverview } from '@/entities/overview';
import { usePointing } from '@/hooks/use-pointing';
import { plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { CheckId } from '../model/checks';
import { checksOf, oldestFirst } from '../model/checks';
import { BehindCheck } from './behind-check';
import { CheckBlock } from './check-block';
import { NothingToDo, TaskList } from './task-list';

const LIMIT = 8;

/**
 * What needs staff. Pointing at a check lists what's behind it. Focus doesn't:
 * Tab passes every check before the list, so it would always end at the last.
 */
export function WorkOverview({ className }: { className?: string }) {
   const overview = useOverview();
   const pointing = usePointing<CheckId | 'all'>('all');
   const { at, tasks, doneToday } = overview;
   const checks = checksOf(overview);
   const pointed = checks.find(({ id, count }) => id === pointing.id && count);

   return (
      <div className={cn('grid gap-px xl:grid-rows-[5fr_6fr]', className)}>
         <BoardCell className="bg-transparent p-0">
            <h2 className="sr-only">What needs attention</h2>
            <ul className="grid min-h-72 flex-1 grid-cols-3 gap-px">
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
         <BoardCell>
            {pointed ? (
               <BehindCheck
                  check={pointed}
                  at={at}
                  limit={LIMIT}
                  onShowAll={pointing.reset}
               />
            ) : (
               <>
                  <BoardCellHeader title="Waiting longest" href="/orders/pending">
                     {plural(tasks.length, 'order')}
                  </BoardCellHeader>
                  {tasks.length ? (
                     <TaskList
                        tasks={oldestFirst(tasks).slice(0, LIMIT)}
                        at={at}
                     />
                  ) : (
                     <NothingToDo doneToday={doneToday} />
                  )}
               </>
            )}
         </BoardCell>
      </div>
   );
}
