'use client';

import { ArrowRightIcon } from '@phosphor-icons/react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

/**
 * One sheet of cells with a hairline between them. The lines are the board's
 * own background, so grids inside it only need `gap-px`.
 */
export const Board = ({ className, ...props }: React.ComponentProps<'div'>) => (
   <div
      className={cn(
         'grid gap-px overflow-hidden rounded-xl border bg-border',
         className,
      )}
      {...props}
   />
);

export const BoardCell = ({
   className,
   ...props
}: React.ComponentProps<'section'>) => (
   <section
      className={cn('flex min-w-0 flex-col bg-background p-4', className)}
      {...props}
   />
);

export function BoardCellHeader({
   title,
   href,
   children,
}: {
   title: string;
   /** The page behind the cell. The title leads there. */
   href?: string;
   /** On the right: a note or an action. */
   children?: React.ReactNode;
}) {
   return (
      <div className="flex min-h-6 items-center justify-between gap-3 text-sm">
         <h2 className="min-w-0 font-medium">
            {href ? (
               <Link
                  href={href}
                  className="group flex items-center gap-1.5 rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
               >
                  <span className="truncate">{title}</span>
                  <ArrowRightIcon
                     aria-hidden
                     className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
                  />
               </Link>
            ) : (
               <span className="block truncate">{title}</span>
            )}
         </h2>
         {children ? (
            <div className="shrink-0 text-muted-foreground">{children}</div>
         ) : null}
      </div>
   );
}
