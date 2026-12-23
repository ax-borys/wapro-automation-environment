import { CheckIcon } from '@phosphor-icons/react';
import { differenceInHours } from 'date-fns';
import Link from 'next/link';
import { tones } from '@/components/ui/tones';
import type { Overview, Task } from '@/entities/overview';
import { formatAge } from '@/lib/format';
import { cn } from '@/lib/utils';
import { checkMeta } from '../model/check-meta';

const iconColors = {
   danger: 'text-red-600 dark:text-red-400',
   warning: 'text-amber-600 dark:text-amber-400',
   info: 'text-blue-600 dark:text-blue-400',
} as const;

export const TaskList = ({ tasks, at }: { tasks: Array<Task>; at: Date }) => (
   <ul className="mt-1 flex flex-1 flex-col divide-y -mx-4">
      {tasks.map((task) => (
         <li key={task.id} className="flex max-h-16 min-h-10 flex-1">
            <TaskRow task={task} at={at} />
         </li>
      ))}
   </ul>
);

function TaskRow({ task, at }: { task: Task; at: Date }) {
   const { icon: Icon, tone, href, action } = checkMeta[task.kind];
   const isOld = differenceInHours(at, task.since) >= 24;

   return (
      <Link
         href={href}
         title={`${action}: ${task.description}`}
         className="flex min-w-0 flex-1 items-center gap-2.5 text-sm outline-none hover:bg-muted/60 focus-visible:bg-muted px-4"
      >
         <Icon
            aria-hidden
            className={cn('size-4 shrink-0', iconColors[tone])}
         />
         <span className="min-w-0 flex-1 truncate">
            <span className="font-medium">{task.title}</span>{' '}
            <span className="text-muted-foreground">{task.description}</span>
         </span>
         <span
            className={cn(
               'whitespace-nowrap tabular-nums',
               isOld
                  ? 'font-medium text-red-700 dark:text-red-400'
                  : 'text-muted-foreground',
            )}
         >
            {formatAge(task.since, at)}
         </span>
      </Link>
   );
}

/** In place of the list: what the day already brought. */
export const NothingToDo = ({
   doneToday: { recorded, sent, delivered },
}: Pick<Overview, 'doneToday'>) => (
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
      <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
         <Done count={recorded}>documents recorded today</Done>
         <Done count={sent}>orders sent today</Done>
         <Done count={delivered}>parcels arrived today</Done>
      </ul>
   </div>
);

const Done = ({ count, children }: { count: number; children: string }) => (
   <li>
      <span className="mr-2 text-2xl font-semibold tracking-tight text-foreground">
         {count}
      </span>
      {children}
   </li>
);
