import type React from 'react';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '../card';
import { cn } from '@/lib/utils';

/*
 * What was bought on the left (main), everything needed to record it on the
 * right (aside).
 */

export function OrderCard({
   className,
   rail,
   children,
   ...props
}: React.ComponentProps<typeof Card> & {
   /** Coloured left edge: needs an invoice, or needs staff to look at it. */
   rail?: 'invoice' | 'attention';
}) {
   return (
      <Card
         size="sm"
         className={cn(
            'relative grid gap-0 py-0 pl-2 lg:grid-cols-[1fr_300px]',
            className,
         )}
         {...props}
      >
         {rail ? (
            <span
               aria-hidden
               className={cn(
                  'absolute inset-y-0 left-0 w-1.5',
                  rail === 'invoice' ? 'bg-violet-500' : 'bg-red-500',
               )}
            />
         ) : null}
         {children}
      </Card>
   );
}

export function OrderCardMain({
   className,
   ...props
}: React.ComponentProps<typeof CardContent>) {
   return (
      <CardContent className={cn('min-w-0 gap-4 py-4', className)} {...props} />
   );
}

export function OrderCardAside({
   className,
   ...props
}: React.ComponentProps<typeof CardContent>) {
   return (
      <CardContent
         className={cn(
            'gap-4 border-t bg-muted/40 py-4 lg:border-t-0 lg:border-l',
            className,
         )}
         {...props}
      />
   );
}

/** Header row inside the main column, which already has the card's padding. */
export function OrderCardHeader({
   className,
   ...props
}: React.ComponentProps<typeof CardHeader>) {
   return (
      <CardHeader className={cn('items-center px-0', className)} {...props} />
   );
}

export function OrderCardTitle({
   className,
   ...props
}: React.ComponentProps<typeof CardTitle>) {
   return (
      <CardTitle
         className={cn('flex items-center gap-3', className)}
         {...props}
      />
   );
}

export const OrderCardAction = CardAction;
