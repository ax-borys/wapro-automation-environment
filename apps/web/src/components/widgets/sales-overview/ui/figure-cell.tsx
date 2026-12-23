import Link from 'next/link';
import { BoardCell } from '@/components/ui/board';
import { Trend } from '@/components/ui/trend';
import { cn } from '@/lib/utils';
import type { Figure } from '../model/figures';

export function FigureCell({
   figure: { name, value, href, context },
   isPointed,
   className,
   ...props
}: {
   figure: Figure;
   isPointed: boolean;
   className?: string;
} & Omit<React.ComponentProps<typeof Link>, 'href' | 'className'>) {
   return (
      <BoardCell className={cn('p-0', className)}>
         <Link
            href={href}
            className={cn(
               'flex flex-1 flex-col justify-center gap-1 px-4 py-3 outline-none hover:bg-muted/60 focus-visible:bg-muted',
               isPointed && 'bg-muted',
            )}
            {...props}
         >
            <h2 className="truncate text-xs text-muted-foreground">{name}</h2>
            <p className="flex flex-wrap items-center gap-x-2">
               <span className="text-xl font-semibold tracking-tight whitespace-nowrap">
                  {value}
               </span>
               {typeof context === 'string' ? (
                  <span className="text-xs whitespace-nowrap text-muted-foreground">
                     {context}
                  </span>
               ) : (
                  <Trend {...context} />
               )}
            </p>
         </Link>
      </BoardCell>
   );
}
