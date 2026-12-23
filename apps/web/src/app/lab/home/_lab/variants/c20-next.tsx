'use client';

import type { Icon } from '@phosphor-icons/react';
import { CloudWarningIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Meter } from '../charts';
import type { HomeData, Period, TaskKind } from '../demo-home';
import { groupsOf } from '../demo-home';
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
import {
   Go,
   age,
   kindMeta,
   lateOf,
   moment,
   money,
   plural,
} from '../shared';
import { clearTint } from '../signals';

type Step = {
   id: string;
   title: string;
   why: string;
   detail: string;
   action: string;
   href: string;
   icon: Icon;
   tint: string;
};

/** Reads on with the buyer's name. */
const STEPS: Record<Exclude<TaskKind, 'failure'>, string> = {
   refund: 'Confirm the refund for',
   unlinked: 'Link a product for',
   receipt: 'Record the receipt for',
   invoice: 'Enter the invoice for',
   send: 'Send the order to',
};

/** Everything to do, one by one: what's broken first, then the oldest. */
function stepsOf(data: HomeData): Array<Step> {
   const late = lateOf(data);

   return [
      ...(late
         ? [
              {
                 id: 'sync',
                 title: `Reconnect ${late.name}`,
                 why: 'New orders and cancellations may be missing until it syncs again.',
                 detail: `Not synced since ${moment(late.syncedAt)}`,
                 action: 'Check the account',
                 href: '/integrations/allegro/configuration',
                 icon: CloudWarningIcon,
                 tint: kindMeta.failure.tint,
              },
           ]
         : []),
      ...groupsOf(data).flatMap(({ kind, tasks }) =>
         tasks.map((task) => ({
            id: task.id,
            title:
               kind === 'failure'
                  ? 'Check the order that wasn’t saved'
                  : `${STEPS[kind]} ${task.buyer}`,
            why: task.note ?? kindMeta[kind].why,
            detail: [
               ...(kind === 'failure' ? [] : [task.items, money(task.total)]),
               `Waiting ${age(task.placedAt)}`,
            ].join(' · '),
            action: kindMeta[kind].action,
            href: kindMeta[kind].href,
            icon: kindMeta[kind].icon,
            tint: kindMeta[kind].tint,
         })),
      ),
   ];
}

/** The page says what to do next, and one click starts it. */
export function C20Next({ data }: { data: HomeData }) {
   const [period, setPeriod] = useState<Period>('today');

   return (
      <Sheet
         data={data}
         period={period}
         onPeriod={setPeriod}
         className="xl:grid-rows-[auto_minmax(16rem,1.28fr)_auto_minmax(13rem,1fr)]"
      >
         <Next data={data} />
         <Progress data={data} />
         <Cell className="p-0 xl:col-span-5">
            <Checks data={data} look="tint" className="[&_a]:py-2" />
         </Cell>
         <NamesCell data={data} limit={7} className="xl:col-span-4" />
         <OffersCell
            data={data}
            period={period}
            runners={1}
            className="xl:col-span-3"
         />
         <FactCells facts={factsOf(data, period)} />
         <MonthsCell data={data} className="xl:col-span-5" />
         <HeatCell data={data} className="xl:col-span-4" />
         <LeaveCell data={data} className="xl:col-span-3" />
      </Sheet>
   );
}

function Next({ data }: { data: HomeData }) {
   const [at, setAt] = useState(0);
   const steps = stepsOf(data);

   if (!steps.length) {
      return (
         <Cell className={cn('justify-center xl:col-span-9', clearTint)}>
            <h2 className="text-2xl font-semibold tracking-tight">
               Everything is done
            </h2>
            <p className="mt-1 text-sm">New orders show up here by themselves.</p>
         </Cell>
      );
   }

   const { title, why, detail, action, href, icon: Sign, tint } = steps[at];

   return (
      <Cell className="xl:col-span-9">
         <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <span
               aria-hidden
               className={cn(
                  'flex size-12 shrink-0 items-center justify-center rounded-xl',
                  tint,
               )}
            >
               <Sign className="size-6" />
            </span>
            <div className="min-w-64 flex-1" aria-live="polite">
               <h2 className="truncate text-xl font-semibold tracking-tight">
                  {title}
               </h2>
               <p className="truncate text-sm text-muted-foreground" title={why}>
                  {why}
               </p>
               <p className="truncate text-sm text-muted-foreground">{detail}</p>
            </div>
            <div className="flex items-center gap-2">
               <Button
                  variant="ghost"
                  onClick={() => setAt((at + 1) % steps.length)}
               >
                  Show another
               </Button>
               <Go href={href} variant="default" size="default">
                  {action}
               </Go>
            </div>
         </div>
      </Cell>
   );
}

function Progress({ data }: { data: HomeData }) {
   const done = data.today.recorded + data.today.sent;
   const left = data.tasks.length;

   return (
      <Cell className="justify-center xl:col-span-3">
         <h2 className="flex items-baseline justify-between gap-3 text-sm">
            <span>
               <span className="text-2xl font-semibold tracking-tight">
                  {done}
               </span>{' '}
               done today
            </span>
            <span className="text-muted-foreground">
               {left ? `${plural(left, 'order')} left` : 'nothing left'}
            </span>
         </h2>
         <Meter
            className="mt-2"
            value={done}
            max={done + left}
            label="Work done today"
         />
      </Cell>
   );
}
