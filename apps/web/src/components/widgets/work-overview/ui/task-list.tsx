import { CheckIcon } from '@phosphor-icons/react';
import type { Task } from '@wae/contract';
import { differenceInHours } from 'date-fns';
import Link from 'next/link';
import { Count } from '@/components/ui/count';
import { Skeleton } from '@/components/ui/skeleton';
import { tones } from '@/components/ui/tones';
import type { useRows } from '@/hooks/use-rows';
import { useShown } from '@/hooks/use-rows';
import { formatAge } from '@/lib/format';
import { cn } from '@/lib/utils';
import { checkMeta } from '../model/check-meta';
import type { OrderTasks } from '../model/tasks';
import { orderTextOf, taskKeyOf, taskTextOf } from '../model/tasks';

const iconColors = {
   danger: 'text-red-600 dark:text-red-400',
   warning: 'text-amber-600 dark:text-amber-400',
   info: 'text-blue-600 dark:text-blue-400',
} as const;

const listClassName = 'mt-1 flex flex-1 flex-col divide-y -mx-4';
const rowClassName = 'flex max-h-16 min-h-10 flex-1';

export const TaskList = ({
   tasks,
   rowOf,
   now,
}: {
   tasks: Array<Task>;
   rowOf: ReturnType<typeof useRows>;
   now: Date;
}) => (
   <ul className={listClassName}>
      {tasks.map((task) => {
         const key = taskKeyOf(task);

         return (
            <li key={key} className={cn(rowClassName, rowOf(key).className)}>
               <TaskRow task={task} now={now} />
            </li>
         );
      })}
   </ul>
);

/** One row per order, with an icon for each thing it needs. */
export const OrderList = ({
   orders,
   rowOf,
   now,
}: {
   orders: Array<OrderTasks>;
   rowOf: ReturnType<typeof useRows>;
   now: Date;
}) => (
   <ul className={listClassName}>
      {orders.map((order) => (
         <li
            key={order.id}
            className={cn(rowClassName, rowOf(order.id).className)}
         >
            <Row {...order} text={orderTextOf(order)} now={now} />
         </li>
      ))}
   </ul>
);

/** The list while it's not known what's on it. */
export const LoadingTasks = ({ count }: { count: number }) => (
   <div className={listClassName}>
      {Array.from({ length: count }, (_, i) => (
         <div key={i} className={cn(rowClassName, 'items-center gap-2.5 px-4')}>
            <Skeleton className="size-4 shrink-0" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-10" />
         </div>
      ))}
   </div>
);

const TaskRow = ({ task, now }: { task: Task; now: Date }) => (
   <Row
      next={task}
      others={[]}
      text={taskTextOf(task)}
      waitingSinceAt={task.waitingSinceAt}
      now={now}
   />
);

/** Leads to the page of what comes first. */
function Row({
   next,
   others,
   text: { title, description },
   waitingSinceAt,
   now,
}: Pick<OrderTasks, 'next' | 'others' | 'waitingSinceAt'> & {
   text: ReturnType<typeof taskTextOf>;
   now: Date;
}) {
   const { href, action } = checkMeta[next.kind];
   const isOld = differenceInHours(now, waitingSinceAt) >= 24;

   return (
      <Link
         href={href}
         title={`${action}: ${taskTextOf(next).description}`}
         className="flex min-w-0 flex-1 items-center gap-2.5 text-sm outline-none hover:bg-muted/60 focus-visible:bg-muted px-4"
      >
         <KindIcon kind={next.kind} />
         <span className="min-w-0 flex-1 truncate">
            <span className="font-medium">{title}</span>{' '}
            <span className="text-muted-foreground">{description}</span>
         </span>
         {others.length ? (
            <span className="flex gap-1.5">
               {others.map(({ kind }) => (
                  <KindIcon key={kind} kind={kind} />
               ))}
            </span>
         ) : null}
         <span
            className={cn(
               'min-w-12 text-right whitespace-nowrap tabular-nums',
               isOld
                  ? 'font-medium text-red-700 dark:text-red-400'
                  : 'text-muted-foreground',
            )}
         >
            {formatAge(waitingSinceAt, now)}
         </span>
      </Link>
   );
}

function KindIcon({ kind }: { kind: Task['kind'] }) {
   const { icon: Icon, name, tone } = checkMeta[kind];

   return (
      <Icon
         role="img"
         aria-label={name}
         className={cn('size-4 shrink-0', iconColors[tone])}
      />
   );
}

/** In place of the list: what the day already brought. */
export const NothingToDo = ({
   recorded,
   sent,
   isLoading,
}: {
   recorded: number;
   sent: number;
   isLoading: boolean;
}) => (
   <div className="mt-2 flex flex-1 flex-col justify-between gap-6">
      <p className="flex items-center gap-3 text-sm">
         <span
            aria-hidden
            className={cn(
               'flex size-8 items-center justify-center rounded-lg',
               tones.success,
            )}
         >
            <CheckIcon className="size-4" />
         </span>
         Nothing to do
      </p>
      <ul
         aria-busy={isLoading}
         className="flex flex-col gap-1 text-sm text-muted-foreground"
      >
         <Done count={recorded} isLoading={isLoading}>
            documents recorded today
         </Done>
         <Done count={sent} isLoading={isLoading}>
            orders sent today
         </Done>
      </ul>
   </div>
);

const Done = ({
   count,
   isLoading,
   children,
}: {
   count: number;
   isLoading: boolean;
   children: string;
}) => (
   <li>
      <Count
         value={count}
         shown={useShown('today')}
         className={cn(
            'mr-2 text-2xl font-semibold tracking-tight',
            !isLoading && 'text-foreground',
         )}
      />
      {children}
   </li>
);
