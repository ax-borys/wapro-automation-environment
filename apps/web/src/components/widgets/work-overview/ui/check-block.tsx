import { CheckIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { Count } from '@/components/ui/count';
import { Skeleton } from '@/components/ui/skeleton';
import { tones } from '@/components/ui/tones';
import { useRows } from '@/hooks/use-rows';
import { cn } from '@/lib/utils';
import { checkMeta } from '../model/check-meta';
import type { Check } from '../model/checks';

/** A problem leads to the page where it's solved; a fine check says so. */
export function CheckBlock({
   check,
   isPointed,
   ...props
}: {
   check: Check;
   isPointed: boolean;
} & Omit<React.ComponentProps<typeof Link>, 'href' | 'className'>) {
   const { name, tone, icon: Icon, href } = checkMeta[check.id];

   // Only after loading it fades in: a check that changes does so at once.
   const row = useRows(
      check.state === 'loading' ? null : { group: check.state, ids: [check.id] },
   )(check.id);

   if (check.state !== 'problem') {
      return <QuietBlock id={check.id} state={check.state} />;
   }

   const { count, detail } = check;

   return (
      <Link
         href={href}
         className={cn(
            'flex min-w-0 flex-1 flex-col justify-between p-3 text-sm outline-none ring-inset hover:brightness-95 focus-visible:ring-3 focus-visible:ring-ring',
            tones[tone],
            isPointed && 'ring-2 ring-current',
         )}
         {...props}
      >
         <span className="flex items-center justify-between gap-2">
            <span className="truncate font-medium">{name}</span>
            <Icon aria-hidden className="size-4 shrink-0" />
         </span>
         <span className={row.className}>
            <Count
               value={count}
               shown={row.shown}
               className="block text-3xl leading-none font-semibold tracking-tight"
            />
            <span className="mt-1 block truncate text-xs" title={detail}>
               {detail}
            </span>
         </span>
      </Link>
   );
}

/** Why a check isn't fine, although it found nothing. */
const notes = {
   unknown: 'Stock unknown',
   'not-connected': 'Not connected',
} as const;

/** Only a fine check has the name and the tick that say so. */
function QuietBlock({
   id,
   state,
}: {
   id: Check['id'];
   state: Exclude<Check['state'], 'problem'>;
}) {
   const { fineName, name } = checkMeta[id];

   return (
      <div
         aria-busy={state === 'loading'}
         className="flex min-w-0 flex-1 flex-col justify-between bg-background p-3 text-sm text-muted-foreground"
      >
         <span className="truncate">{state === 'fine' ? fineName : name}</span>
         {state === 'fine' ? (
            <CheckIcon
               aria-label="Fine"
               className="size-5 text-green-600 dark:text-green-400"
            />
         ) : null}
         {state === 'unknown' || state === 'not-connected' ? (
            <span className="truncate text-xs">{notes[state]}</span>
         ) : null}
         {state === 'loading' ? (
            // As high as a count and its detail.
            <span className="flex flex-col gap-1.5">
               <Skeleton className="h-7 w-10" />
               <Skeleton className="h-3 w-4/5" />
            </span>
         ) : null}
      </div>
   );
}
