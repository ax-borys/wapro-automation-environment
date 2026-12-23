import type { FullOrder } from '@wae/contract';
import { formatWindow } from '@wae/kernel';
import { ArrowsClockwiseIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import {
   AppDialog,
   AppDialogCancel,
   AppDialogContent,
   AppDialogDescription,
   AppDialogFooter,
   AppDialogHeader,
   AppDialogSubmit,
   AppDialogTitle,
} from '@/components/ui/app-dialog';
import { Field, FieldDescription, FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useOrderChanges } from '@/entities/order';

/** How long this order is checked for changes once it's shipped. */
export function SetTrackingWindow({
   order,
   onClosed,
}: {
   order: FullOrder;
   onClosed: () => void;
}) {
   const own = order.trackedOrder?.window ?? 0;
   const [value, setValue] = useState(own > 0 ? formatWindow(own) : '');
   const { setTrackingWindow } = useOrderChanges();

   return (
      <AppDialog
         defaultOpen
         onSubmit={() =>
            setTrackingWindow({ orderId: order.id, window: value })
         }
         onClosed={onClosed}
      >
         <AppDialogContent>
            <AppDialogHeader>
               <AppDialogTitle>
                  <ArrowsClockwiseIcon /> Check for changes
               </AppDialogTitle>
               <AppDialogDescription>
                  Until everything is shipped, the order is always checked.
               </AppDialogDescription>
            </AppDialogHeader>
            <FieldGroup>
               <Field>
                  <Label htmlFor="tracking-window">
                     How long after shipping
                  </Label>
                  <Input
                     id="tracking-window"
                     autoFocus
                     autoComplete="off"
                     placeholder="7d"
                     value={value}
                     onChange={(e) => setValue(e.target.value)}
                  />
                  <FieldDescription>For example 12h or 7d.</FieldDescription>
               </Field>
            </FieldGroup>
            <AppDialogFooter>
               <AppDialogCancel />
               <AppDialogSubmit disabled={!value.trim()} />
            </AppDialogFooter>
         </AppDialogContent>
      </AppDialog>
   );
}
