import type { PositionVat } from '@/entities/order';
import { cn } from '@/lib/utils';
import { Badge } from '../badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip';

/** The look of the VAT rate and the quantity. */
export const pill =
   'h-7 min-w-12 rounded-md px-1.5 text-sm font-semibold tabular-nums';

export function VatPill({ vat }: { vat: PositionVat }) {
   if (vat.type === 'unknown') {
      return (
         <Badge
            variant="outline"
            title="Unknown until it is linked to a product"
            className={cn(pill, 'border-dashed text-muted-foreground')}
         >
            —
         </Badge>
      );
   }

   if (vat.type === 'mixed') {
      return (
         <Tooltip>
            <TooltipTrigger asChild>
               <Badge
                  variant="outline"
                  tabIndex={0}
                  className={cn(
                     pill,
                     'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200',
                  )}
               >
                  Mixed
               </Badge>
            </TooltipTrigger>
            <TooltipContent>
               Products in this offer have different VAT rates:{' '}
               {vat.rates.map((rate) => `${rate}%`).join(', ')}
            </TooltipContent>
         </Tooltip>
      );
   }

   return (
      <Badge
         variant="outline"
         className={cn(
            pill,
            // Anything but the standard rate is easy to miss on a receipt.
            vat.rate !== 23 &&
               'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-200',
         )}
      >
         {vat.rate}%
      </Badge>
   );
}
