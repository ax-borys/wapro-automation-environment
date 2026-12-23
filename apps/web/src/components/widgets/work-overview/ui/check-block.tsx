import { CheckIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { tones } from '@/components/ui/tones';
import { cn } from '@/lib/utils';
import { checkMeta } from '../model/check-meta';
import type { Check } from '../model/checks';

/** A problem leads to the page where it's solved; a fine check says so. */
export function CheckBlock({
   check: { id, count, detail },
   isPointed,
   ...props
}: {
   check: Check;
   isPointed: boolean;
} & Omit<React.ComponentProps<typeof Link>, 'href' | 'className'>) {
   const { fineName, name, tone, icon: Icon, href } = checkMeta[id];

   if (!count) {
      return (
         <div className="flex min-w-0 flex-1 flex-col justify-between bg-background p-3 text-sm text-muted-foreground">
            <span className="truncate">{fineName}</span>
            <CheckIcon
               aria-label="Fine"
               className="size-5 text-green-600 dark:text-green-400"
            />
         </div>
      );
   }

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
         <span>
            <span className="block text-3xl leading-none font-semibold tracking-tight">
               {count}
            </span>
            <span className="mt-1 block truncate text-xs" title={detail}>
               {detail}
            </span>
         </span>
      </Link>
   );
}
