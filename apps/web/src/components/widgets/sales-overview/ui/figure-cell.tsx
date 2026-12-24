import type { Period } from '@wae/kernel';
import Link from 'next/link';
import { BoardCell } from '@/components/ui/board';
import { Count } from '@/components/ui/count';
import { Trend } from '@/components/ui/trend';
import { useShown } from '@/hooks/use-rows';
import { cn } from '@/lib/utils';
import type { Figure } from '../model/figures';

export function FigureCell({
   figure: { name, value, textOf, href, context },
   isLoading,
   isPointed,
   period,
   className,
   ...props
}: {
   figure: Figure;
   isLoading: boolean;
   isPointed: boolean;
   period: Period;
   className?: string;
} & Omit<React.ComponentProps<typeof Link>, 'href' | 'className'>) {
   const number = isLoading ? 0 : value;
   // Nothing counts from or to a "–".
   const shown = useShown(number === null ? 'nothing' : period);

   return (
      <BoardCell className={cn('p-0', className)} aria-busy={isLoading}>
         <Link
            href={href}
            className={cn(
               'flex flex-1 flex-col justify-center gap-1 px-4 py-3 outline-none hover:bg-muted/60 focus-visible:bg-muted',
               isPointed && 'bg-muted',
            )}
            {...props}
         >
            <h2 className="truncate text-xs text-muted-foreground">{name}</h2>
            {/* In a narrow cell the change can need a second line. Its room is
                there from the start, so nothing jumps when the numbers come. */}
            <p className="flex flex-wrap content-start items-center gap-x-2 max-xl:min-h-12">
               <span
                  className={cn(
                     'text-xl font-semibold tracking-tight whitespace-nowrap',
                     isLoading && 'text-muted-foreground',
                  )}
               >
                  {number === null ? (
                     '–'
                  ) : (
                     <Count value={number} textOf={textOf} shown={shown} />
                  )}
               </span>
               {isLoading ? null : <Context context={context} />}
            </p>
         </Link>
      </BoardCell>
   );
}

function Context({ context }: Pick<Figure, 'context'>) {
   if (context === null) {
      return null;
   }

   return typeof context === 'string' ? (
      <span className="text-xs whitespace-nowrap text-muted-foreground">
         {context}
      </span>
   ) : (
      <Trend {...context} />
   );
}
